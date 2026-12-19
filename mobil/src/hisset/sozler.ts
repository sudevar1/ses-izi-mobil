// sozler.ts: Şarkı sözlerini LRCLIB'den (ücretsiz, açık, topluluk tarafından oluşturulan söz veritabanı)
// alır ve 30 sn'lik önizlemeyle eşler.
//
// Sorun: LRCLIB'in zaman damgalı sözleri TAM şarkının zamanına göredir; Deezer önizlemesinin şarkının
// neresinden alındığı ise bilinmez.
// 1. yol (kesin): 6_soz_esle.py önizlemeyi bilgisayarda Whisper ses tanımadan geçirip söylenen kelimeleri
//    sözlerle eşler ve sonucu assets/veri/soz_ofset.json'a yazar. Şarkı bu dosyadaysa o kullanılır.
// 2. yol (yedek, tahmini eşleme): şarkının melodi/vokal katmanındaki
// "girişler" (enerjinin aniden arttığı anlar) ile söz satırlarının başlangıç anları karşılaştırılır;
// en çok örtüşen başlangıç noktası seçilir. Kullanıcı gerekirse ◀ ▶ ile elle kaydırabilir.

import { useEffect, useState } from 'react';
import { Platform } from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';
import { Sarki, normalize } from '../veri';
import { ADIM, HissetKaydi, N_KARE } from './kayit';

export type SozSatiri = { t: number; metin: string };
export type Sozler = { senkron: SozSatiri[] | null; duz: string | null; kaynakAd: string; kaynakSanatci: string };
type Eslesme = { ofset: number; guven: 'düşük' | 'orta' | 'yüksek'; yontem: 'ses' | 'tahmin' | 'elle' };

// 6_soz_esle.py'nin çıktısı: { deezer_id: { l: lrclib kaydı, o: ofset sn, g: güven 1-2 } }
const ONCEDEN = require('../../assets/veri/soz_ofset.json') as Record<string, { l?: number; o?: number; g?: number }>;

const BASLIK = { 'Lrclib-Client': 'SesIzi/1.0 (universite veri madenciligi projesi)' };

// "Şarkı (feat. X) - Remastered 2011" -> "Şarkı"
const sadeAd = (s: string) => s.replace(/\s*[([].*?[)\]]/g, '').replace(/\s+-\s+.*$/, '').trim();

/** LRC biçimi: "[01:23.45] söz" (bir satırda birden fazla zaman etiketi olabilir) */
export function lrcCoz(lrc: string): SozSatiri[] {
  const satirlar: SozSatiri[] = [];
  for (const satir of lrc.split(/\r?\n/)) {
    const etiketler = [...satir.matchAll(/\[(\d+):(\d+(?:\.\d+)?)\]/g)];
    if (!etiketler.length) continue;
    const metin = satir.replace(/\[[^\]]*\]/g, '').trim();
    for (const e of etiketler) satirlar.push({ t: Number(e[1]) * 60 + Number(e[2]), metin });
  }
  return satirlar.sort((a, b) => a.t - b.t);
}

const onbellek = new Map<number, Sozler | null>();

// Kullanıcının elle yaptığı eşlemeler telefonda saklanır: bir kez "şu satır şimdi söyleniyor"
// demek yeter, uygulama kapanıp açılınca da hatırlanır.
const ELLE_DOSYA = (FileSystem.documentDirectory ?? '') + 'soz_ofset_elle.json';
const elle = new Map<number, number>();
const kalici = Platform.OS !== 'web' && !!FileSystem.documentDirectory;
if (kalici) {
  FileSystem.readAsStringAsync(ELLE_DOSYA)
    .then((x) => Object.entries(JSON.parse(x) as Record<string, number>).forEach(([k, v]) => elle.set(Number(k), v)))
    .catch(() => {});
}
function elleKaydet() {
  if (!kalici) return;
  FileSystem.writeAsStringAsync(ELLE_DOSYA, JSON.stringify(Object.fromEntries(elle))).catch(() => {});
}
const ofsetler = new Map<number, Eslesme>();     // şarkı -> önizlemenin tam şarkıdaki başlangıcı (sn)

async function ara(params: Record<string, string>) {
  const q = Object.entries(params).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&');
  const r = await fetch(`https://lrclib.net/api/search?${q}`, { headers: BASLIK });
  if (!r.ok) return [];
  return (await r.json()) as any[];
}

const kayittan = (a: any): Sozler => ({
  senkron: a.syncedLyrics ? lrcCoz(a.syncedLyrics).filter((x) => x.metin) : null,
  duz: a.plainLyrics ?? null, kaynakAd: a.trackName, kaynakSanatci: a.artistName,
});

const yolda = new Map<number, Promise<Sozler | null>>();   // aynı şarkı için aynı anda iki istek atma

export function sozleriGetir(s: Sarki): Promise<Sozler | null> {
  if (onbellek.has(s.id)) return Promise.resolve(onbellek.get(s.id)!);
  let p = yolda.get(s.id);
  if (!p) {
    p = getir(s).finally(() => yolda.delete(s.id));
    yolda.set(s.id, p);
  }
  return p;
}

async function getir(s: Sarki): Promise<Sozler | null> {
  // Bilgisayarda eşlenen şarkı: ofset o söz kaydına göre hesaplandı, aynı kaydı çek
  const l = ONCEDEN[String(s.id)]?.l;
  if (l) {
    try {
      const r = await fetch(`https://lrclib.net/api/get/${l}`, { headers: BASLIK });
      if (r.ok) { const sonuc = kayittan(await r.json()); onbellek.set(s.id, sonuc); return sonuc; }
    } catch {}
  }
  const ad = sadeAd(s.s), sanatci = normalize(s.a);
  let adaylar = await ara({ track_name: ad, artist_name: s.a });
  if (!adaylar.length) adaylar = await ara({ q: `${s.a} ${ad}` });
  // aynı sanatçı ve zaman damgalı olanlar önce
  const puan = (a: any) =>
    (normalize(a.artistName ?? '').includes(sanatci) || sanatci.includes(normalize(a.artistName ?? '')) ? 4 : 0) +
    (normalize(a.trackName ?? '') === normalize(ad) ? 2 : 0) +
    (a.syncedLyrics ? 1 : 0) - (a.instrumental ? 10 : 0);
  const iyi = adaylar.filter((a) => a.syncedLyrics || a.plainLyrics).sort((a, b) => puan(b) - puan(a))[0];
  const sonuc: Sozler | null = iyi && puan(iyi) >= 4 ? kayittan(iyi) : null;
  onbellek.set(s.id, sonuc);
  return sonuc;
}

/** Önizlemenin tam şarkının hangi saniyesinden başladığını tahmin eder */
export function ofsetTahmin(satirlar: SozSatiri[], kayit: HissetKaydi): Eslesme {
  const h = tahminHesapla(satirlar, kayit);
  return { ...h, yontem: 'tahmin' };
}

function tahminHesapla(satirlar: SozSatiri[], kayit: HissetKaydi): Omit<Eslesme, 'yontem'> {
  // melodi/vokal girişleri: 0.3 sn içindeki artış, z-puanına çevrilmiş
  const m = kayit.melodi;
  const giris = new Float32Array(N_KARE);
  for (let i = 3; i < N_KARE; i++) giris[i] = Math.max(0, m[i] - m[i - 3]);
  let ort = 0; giris.forEach((v) => (ort += v)); ort /= N_KARE;
  let sd = 0; giris.forEach((v) => (sd += (v - ort) ** 2)); sd = Math.sqrt(sd / N_KARE) || 1;
  const z = Array.from(giris, (v) => (v - ort) / sd);
  const yakinEnIyi = (i: number) => {
    let e = -Infinity;
    for (let d = -2; d <= 2; d++) if (i + d >= 0 && i + d < N_KARE) e = Math.max(e, z[i + d]);
    return e;
  };
  const son = satirlar.length ? satirlar[satirlar.length - 1].t : 0;
  const puanlar: { s: number; p: number }[] = [];
  for (let s = 0; s <= Math.max(0, son - 10); s += ADIM) {
    let p = 0, n = 0;
    for (const x of satirlar) {
      if (x.t < s || x.t >= s + 29.5) continue;
      p += yakinEnIyi(Math.round((x.t - s) / ADIM));
      n++;
    }
    if (n >= 2) puanlar.push({ s, p });
  }
  if (!puanlar.length) return { ofset: 0, guven: 'düşük' };
  puanlar.sort((a, b) => b.p - a.p);
  const en = puanlar[0];
  const ikinci = puanlar.find((x) => Math.abs(x.s - en.s) > 5);
  const fark = ikinci ? (en.p - ikinci.p) / (Math.abs(en.p) + 1e-9) : 1;
  return { ofset: Math.round(en.s * 10) / 10, guven: fark > 0.35 ? 'yüksek' : fark > 0.15 ? 'orta' : 'düşük' };
}

export type SozDurumu =
  | { durum: 'yukleniyor' } | { durum: 'yok' } | { durum: 'hata' }
  | { durum: 'hazir'; sozler: Sozler; ofset: number; guven: string; yontem: Eslesme['yontem'];
      /** false: sadece melodi tahmini var ve güvenilir değil; sözleri karaoke gibi göstermeyip kullanıcıdan bir dokunuş iste */
      kesin: boolean;
      ofsetDegistir: (d: number) => void; ofsetAyarla: (o: number) => void; sifirla: () => void };

/** Önce ses tanıma sonucu (varsa), yoksa melodi tahmini */
function ilkEslesme(id: number, satirlar: SozSatiri[] | null, kayit: HissetKaydi | null): Eslesme | null {
  if (elle.has(id)) return { ofset: elle.get(id)!, guven: 'yüksek', yontem: 'elle' };
  const o = ONCEDEN[String(id)];
  if (o?.o != null) return { ofset: o.o, guven: o.g === 2 ? 'yüksek' : 'orta', yontem: 'ses' };
  if (satirlar && kayit) return ofsetTahmin(satirlar, kayit);
  return null;
}

/** Seçili şarkının sözleri ve tahmini eşlemesi */
export function useSozler(sarki: Sarki, kayit: HissetKaydi | null, etkin = true): SozDurumu {
  const [sozler, setSozler] = useState<{ id: number; s: Sozler | null; hata?: boolean } | null>(null);
  const [, yenile] = useState(0);

  useEffect(() => {
    if (!etkin) return;
    let canli = true;
    if (onbellek.has(sarki.id)) { setSozler({ id: sarki.id, s: onbellek.get(sarki.id)! }); return; }
    setSozler(null);
    sozleriGetir(sarki)
      .then((s) => canli && setSozler({ id: sarki.id, s }))
      .catch(() => canli && setSozler({ id: sarki.id, s: null, hata: true }));
    return () => { canli = false; };
  }, [sarki.id, etkin]);

  if (!sozler || sozler.id !== sarki.id) return { durum: 'yukleniyor' };
  if (sozler.hata) return { durum: 'hata' };
  if (!sozler.s) return { durum: 'yok' };
  const s = sozler.s;
  if (s.senkron && !ofsetler.has(sarki.id)) {
    const ilk = ilkEslesme(sarki.id, s.senkron, kayit);
    if (ilk) ofsetler.set(sarki.id, ilk);
  }
  const e: Eslesme = ofsetler.get(sarki.id) ?? { ofset: 0, guven: 'düşük', yontem: 'tahmin' };
  const ayarla = (o: number) => {
    const ofset = Math.max(0, Math.round(o * 10) / 10);
    ofsetler.set(sarki.id, { ofset, guven: 'yüksek', yontem: 'elle' });
    elle.set(sarki.id, ofset);
    elleKaydet();
    yenile((x) => x + 1);
  };
  return {
    durum: 'hazir', sozler: s, ofset: e.ofset, guven: e.guven, yontem: e.yontem,
    kesin: e.yontem !== 'tahmin' || e.guven === 'yüksek',
    ofsetDegistir: (d) => ayarla(e.ofset + d),
    ofsetAyarla: ayarla,
    sifirla: () => {
      if (elle.delete(sarki.id)) elleKaydet();
      const ilk = ilkEslesme(sarki.id, s.senkron, kayit);
      if (ilk) ofsetler.set(sarki.id, ilk); else ofsetler.delete(sarki.id);
      yenile((x) => x + 1);
    },
  };
}

/** Önizlemedeki t anına denk gelen satır indeksi (-1: henüz söz yok) */
export function aktifSatir(satirlar: SozSatiri[], ofset: number, t: number) {
  const tam = ofset + t;
  let i = -1;
  for (let k = 0; k < satirlar.length; k++) { if (satirlar[k].t <= tam) i = k; else break; }
  return i;
}
