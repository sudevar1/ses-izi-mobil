// durum.tsx
// Uygulamanın ortak durumu. Hız için ÜÇ ayrı parçaya bölündü:
//   useSecim()    : seçili şarkı ve öneri ayarları    (sadece şarkı/ayar değişince günceller)
//   useOynatici() : hangi şarkı çalıyor, çal/durdur   (sadece çal/durdur anında günceller)
//   useIlerleme() : çalma ilerlemesi (0..1)            (çalarken saniyede 4 kez günceller)
// Böylece şarkı çalarken saniyede 4 kez gelen ilerleme bilgisi sadece ilerleme
// çubuklarını yeniden çizer; listeler, haritalar ve grafikler boşuna yeniden çizilmez.
//
// Ses dosyaları telefonda tutulmaz: çalma anında Deezer API'den
// şarkının güncel 30 sn önizleme linki alınır ve oradan çalınır.

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AudioPlayer, setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { Sarki, baslangicSarkisi } from './veri';

type Ayarlar = { oneriSayisi: number; ayniTur: boolean; farkliSanatci: boolean };

type Secim = {
  secili: Sarki;
  sec: (s: Sarki) => void;
  ayarlar: Ayarlar;
  ayarla: (a: Partial<Ayarlar>) => void;
};

type Oynatici = {
  oynatici: AudioPlayer;
  calanId: number | null;
  caliyor: boolean;
  yukleniyor: boolean;
  hata: string | null;
  calDurdur: (s: Sarki) => void;
  cal: (s: Sarki, bastan?: boolean) => Promise<void>;
  durdur: () => void;
};

const SecimBaglam = createContext<Secim | null>(null);
const OynaticiBaglam = createContext<Oynatici | null>(null);
const IlerlemeBaglam = createContext<number>(0);

export const useSecim = () => {
  const d = useContext(SecimBaglam);
  if (!d) throw new Error('DurumSaglayici eksik');
  return d;
};
export const useOynatici = () => {
  const d = useContext(OynaticiBaglam);
  if (!d) throw new Error('DurumSaglayici eksik');
  return d;
};
export const useIlerleme = () => useContext(IlerlemeBaglam);

// Deezer önizleme linkleri bir süre sonra geçersiz olur; bu yüzden
// her şarkı için linki 10 dakika saklıyoruz, sonra yeniden alıyoruz.
const linkOnbellek = new Map<number, { url: string; zaman: number }>();
async function onizlemeLinki(id: number): Promise<string> {
  const eski = linkOnbellek.get(id);
  if (eski && Date.now() - eski.zaman < 10 * 60 * 1000) return eski.url;
  for (let deneme = 0; deneme < 3; deneme++) {
    const cevap = await fetch(`https://api.deezer.com/track/${id}`);
    const bilgi = await cevap.json();
    if (bilgi?.error?.code === 4) { // kota aşıldı, biraz bekle
      await new Promise((r) => setTimeout(r, 1500));
      continue;
    }
    if (bilgi?.error) throw new Error('Şarkı Deezer\'da bulunamadı');
    if (!bilgi?.preview) throw new Error('Bu şarkının önizlemesi yok');
    linkOnbellek.set(id, { url: bilgi.preview, zaman: Date.now() });
    return bilgi.preview;
  }
  throw new Error('Deezer şu an meşgul, tekrar dene');
}

// Başlangıçta seçili gelen şarkı (Manifest varsa onun en popüler şarkısı)
const ilkSarki = baslangicSarkisi();

export function DurumSaglayici({ children }: { children: React.ReactNode }) {
  // ---- seçim ----
  const [secili, setSecili] = useState<Sarki>(ilkSarki);
  const [ayarlar, setAyarlar] = useState<Ayarlar>({ oneriSayisi: 6, ayniTur: false, farkliSanatci: true });
  const ayarla = useCallback((a: Partial<Ayarlar>) => setAyarlar((o) => ({ ...o, ...a })), []);
  const secim = useMemo<Secim>(() => ({ secili, sec: setSecili, ayarlar, ayarla }), [secili, ayarlar, ayarla]);

  // ---- oynatıcı ----
  const oynatici = useAudioPlayer(null, { updateInterval: 250 });
  const durum = useAudioPlayerStatus(oynatici);
  const [calanId, setCalanId] = useState<number | null>(null);
  const [linkAliniyor, setLinkAliniyor] = useState(false);
  const [hata, setHata] = useState<string | null>(null);

  // fonksiyonlar her seferinde yeniden oluşmasın diye güncel değerleri ref'te tutuyoruz
  const son = useRef({ calanId, yuklu: durum.isLoaded, caliyor: durum.playing });
  son.current = { calanId, yuklu: durum.isLoaded, caliyor: durum.playing };

  useEffect(() => {
    // iPhone sessiz moddayken de ses gelsin
    setAudioModeAsync({ playsInSilentMode: true }).catch(() => {});
  }, []);

  // Şarkı bitince başa sar
  useEffect(() => {
    if (durum.didJustFinish) {
      oynatici.pause();
      oynatici.seekTo(0).catch(() => {});
    }
  }, [durum.didJustFinish, oynatici]);

  const cal = useCallback(async (s: Sarki, bastan = false) => {
    setHata(null);
    if (son.current.calanId === s.id && son.current.yuklu) {
      if (bastan) await oynatici.seekTo(0).catch(() => {});
      oynatici.play();
      return;
    }
    try {
      setLinkAliniyor(true);
      setCalanId(s.id);
      oynatici.pause();
      const url = await onizlemeLinki(s.id);
      oynatici.replace({ uri: url });
      oynatici.play();
    } catch (e: any) {
      setHata(e?.message ?? 'Önizleme açılamadı (internet bağlantını kontrol et)');
      setCalanId(null);
    } finally {
      setLinkAliniyor(false);
    }
  }, [oynatici]);

  const durdur = useCallback(() => oynatici.pause(), [oynatici]);

  const calDurdur = useCallback((s: Sarki) => {
    if (son.current.calanId === s.id && son.current.caliyor) durdur();
    else cal(s);
  }, [cal, durdur]);

  const yukleniyor = linkAliniyor || (calanId !== null && durum.isBuffering && !durum.playing);
  const oynaticiDeger = useMemo<Oynatici>(() => ({
    oynatici, calanId, caliyor: durum.playing, yukleniyor, hata, calDurdur, cal, durdur,
  }), [oynatici, calanId, durum.playing, yukleniyor, hata, calDurdur, cal, durdur]);

  // ---- ilerleme (en sık değişen; ayrı tutuluyor) ----
  const ilerleme = durum.duration > 0 ? Math.round((durum.currentTime / durum.duration) * 200) / 200 : 0;

  return (
    <SecimBaglam.Provider value={secim}>
      <OynaticiBaglam.Provider value={oynaticiDeger}>
        <IlerlemeBaglam.Provider value={ilerleme}>{children}</IlerlemeBaglam.Provider>
      </OynaticiBaglam.Provider>
    </SecimBaglam.Provider>
  );
}
