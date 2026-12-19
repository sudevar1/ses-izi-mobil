// Ritim.tsx: Hisset > Ritim oyunu (ve küçük deney aracı)
// Şarkı çalarken kullanıcı vuruşlarla birlikte ekrana dokunur; uygulama isabeti ölçer.
// Üç koşul: Görsel + titreşim / Sadece titreşim / Sadece görsel.
// Sonuçlar telefonda saklanır ve koşullara göre karşılaştırılır: "titreşim ritmi
// tutturmaya yardım ediyor mu?" sorusu ölçülebilir hale gelir.

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Platform, Pressable, Share, StyleSheet, Text, View } from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';
import { useOynatici } from '../durum';
import { Sarki } from '../veri';
import { R, DEGRADE } from '../tema';
import { Cip } from '../bilesenler/ortak';
import { Guc, kickTitret, tizTitret } from '../titresim';
import { HissetKaydi } from './kayit';
import { OlayIsaretcisi, ZamanTahmini } from './zaman';
import { Seritler } from './Seritler';
import { LinearGradient } from 'expo-linear-gradient';

type Mod = 'ikisi' | 'titresim' | 'gorsel';
const MODLAR: { anahtar: Mod; ad: string; aciklama: string }[] = [
  { anahtar: 'ikisi', ad: '👀+📳 İkisi', aciklama: 'Vuruşları hem görürsün hem hissedersin.' },
  { anahtar: 'titresim', ad: '📳 Sadece titreşim', aciklama: 'Ekranda ipucu yok, sadece titreşime göre dokun.' },
  { anahtar: 'gorsel', ad: '👀 Sadece görsel', aciklama: 'Titreşim kapalı, sadece ekrandaki şeride bakarak dokun.' },
];
// Hangi katmanın vuruşlarına dokunulacak
type Hedef = 'kick' | 'tiz' | 'vurus';
const HEDEFLER: { anahtar: Hedef; ad: string; aciklama: string }[] = [
  { anahtar: 'kick', ad: '🥁 Bas davul', aciklama: 'bas davul vuruşlarıyla' },
  { anahtar: 'tiz', ad: '👏 Trampet / zil', aciklama: 'trampet ve zil vuruşlarıyla' },
  { anahtar: 'vurus', ad: '🎵 Genel ritim', aciklama: 'şarkının genel vuruşlarıyla' },
];
const PENCERE = 0.2;   // ±200 ms içindeki dokunuş "isabet" sayılır

export type Sonuc = {
  tarih: string; sarki: string; sanatci: string; mod: Mod; hedefTur?: Hedef;
  hedef: number; isabet: number; oran: number; sapmaMs: number; tutarlilikMs: number; fazlaDokunus: number;
};

const DOSYA = (FileSystem.documentDirectory ?? '') + 'ritim_sonuclari.json';
let bellek: Sonuc[] = [];
async function sonuclariOku(): Promise<Sonuc[]> {
  if (Platform.OS === 'web' || !FileSystem.documentDirectory) return bellek;
  try { return JSON.parse(await FileSystem.readAsStringAsync(DOSYA)); } catch { return []; }
}
async function sonuclariYaz(liste: Sonuc[]) {
  bellek = liste;
  if (Platform.OS === 'web' || !FileSystem.documentDirectory) return;
  try { await FileSystem.writeAsStringAsync(DOSYA, JSON.stringify(liste)); } catch {}
}

/** Dokunuşları hedeflerle eşleştirir: her hedefe en yakın, kullanılmamış dokunuş (±PENCERE) */
function puanla(hedefler: number[], dokunuslar: number[]) {
  const kullanildi = new Array(dokunuslar.length).fill(false);
  const sapmalar: number[] = [];
  for (const h of hedefler) {
    let en = -1, enFark = PENCERE;
    dokunuslar.forEach((d, i) => {
      const f = Math.abs(d - h);
      if (!kullanildi[i] && f <= enFark) { en = i; enFark = f; }
    });
    if (en >= 0) { kullanildi[en] = true; sapmalar.push((dokunuslar[en] - h) * 1000); }
  }
  const ort = sapmalar.length ? sapmalar.reduce((a, b) => a + b, 0) / sapmalar.length : 0;
  const std = sapmalar.length > 1 ? Math.sqrt(sapmalar.reduce((a, b) => a + (b - ort) ** 2, 0) / (sapmalar.length - 1)) : 0;
  return { isabet: sapmalar.length, sapmaMs: ort, tutarlilikMs: std, fazla: kullanildi.filter((k) => !k).length };
}

type Props = { sarki: Sarki; kayit: HissetKaydi; genislik: number; aktif: boolean; guc: Guc };

export function Ritim({ sarki, kayit, genislik, aktif, guc }: Props) {
  const { oynatici, calanId, cal, durdur } = useOynatici();
  const [mod, setMod] = useState<Mod>('ikisi');
  const [hedefTur, setHedefTur] = useState<Hedef>(kayit.kick.length >= 8 ? 'kick' : 'vurus');
  const [durum, setDurum] = useState<'hazir' | 'oynuyor' | 'bitti'>('hazir');
  const [t, setT] = useState(0);
  const [geriBildirim, setGeriBildirim] = useState<{ yazi: string; iyi: boolean; zaman: number } | null>(null);
  const [sonSonuc, setSonSonuc] = useState<Sonuc | null>(null);
  const [gecmis, setGecmis] = useState<Sonuc[]>([]);
  const dokunuslar = useRef<number[]>([]);
  const zaman = useRef(new ZamanTahmini());
  const enSonT = useRef(0);
  const flas = useRef(0);

  // Seçilen katmanın vuruşları (her biri zaman + güç)
  const olaylar = useMemo(() => (
    hedefTur === 'kick' ? kayit.kick : hedefTur === 'tiz' ? kayit.tiz : kayit.vurus.map((t) => ({ t, g: 0.8 }))
  ), [kayit, hedefTur]);
  const hedefler = useMemo(() => olaylar.map((o) => o.t), [olaylar]);
  const yeterli = (h: Hedef) => (h === 'kick' ? kayit.kick : h === 'tiz' ? kayit.tiz : kayit.vurus).length >= 6;
  // Şeritte gösterim: seçilen katmanı "davul" şeridinde göster
  const seritKaydi = useMemo(() => ({ ...kayit, kick: olaylar, tiz: [] }), [kayit, olaylar]);

  useEffect(() => { sonuclariOku().then(setGecmis); }, []);

  // Oyun döngüsü
  useEffect(() => {
    if (!aktif || durum !== 'oynuyor') return;
    let canli = true, sonCizim = 0, basladi = false;
    zaman.current = new ZamanTahmini();
    const isaretci = new OlayIsaretcisi(hedefler);
    const dongu = () => {
      if (!canli) return;
      const { t: z, oynuyor, simdi } = zaman.current.oku(oynatici, calanId === sarki.id);
      // Oyun ancak şarkı gerçekten BAŞTAN çalmaya başlayınca başlamış sayılır.
      // (Tekrar oynarken oynatıcı bir an eski konumu, ör. 29. saniyeyi bildirebiliyor;
      //  bu "şarkı bitti" sanılıp oyun hemen kapanıyordu.)
      if (oynuyor && z < 2) basladi = true;
      const yeni = basladi ? isaretci.ilerle(z) : [];
      if (oynuyor && yeni.length) {
        flas.current = 1;
        if (mod !== 'gorsel') {
          const o = olaylar[yeni[yeni.length - 1]];
          if (hedefTur === 'tiz') tizTitret(Math.max(0.7, o.g), guc); else kickTitret(Math.max(0.6, o.g), guc);
        }
      }
      flas.current *= 0.85;
      // bitti mi? (şarkı sonu, durduruldu ya da başa sarıldı)
      if (basladi && (z >= 29.6 || (!oynuyor && z < enSonT.current - 1) || (!oynuyor && z >= 28.5))) {
        canli = false;
        bitir(Math.max(enSonT.current, z));
        return;
      }
      if (basladi) enSonT.current = Math.max(enSonT.current, z);
      if (simdi - sonCizim > 33) { sonCizim = simdi; setT(z); }
      requestAnimationFrame(dongu);
    };
    requestAnimationFrame(dongu);
    return () => { canli = false; };
  }, [aktif, durum, mod, guc, hedefler, olaylar, hedefTur, oynatici, calanId, sarki.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const basla = async () => {
    dokunuslar.current = [];
    enSonT.current = 0;
    setSonSonuc(null);
    setGeriBildirim(null);
    setDurum('oynuyor');
    await cal(sarki, true);
  };

  const bitir = (bitis: number) => {
    durdur();
    const oynanan = hedefler.filter((h) => h > 0.3 && h <= bitis);
    const p = puanla(oynanan, dokunuslar.current);
    const sonuc: Sonuc = {
      tarih: new Date().toISOString(), sarki: sarki.s, sanatci: sarki.a, mod, hedefTur,
      hedef: oynanan.length, isabet: p.isabet, oran: oynanan.length ? p.isabet / oynanan.length : 0,
      sapmaMs: Math.round(p.sapmaMs), tutarlilikMs: Math.round(p.tutarlilikMs), fazlaDokunus: p.fazla,
    };
    setSonSonuc(sonuc);
    setDurum('bitti');
    if (sonuc.hedef >= 5) {
      setGecmis((g) => { const yeni = [...g, sonuc]; sonuclariYaz(yeni); return yeni; });
    }
  };

  const dokun = () => {
    if (durum !== 'oynuyor') return;
    const { t: z } = zaman.current.oku(oynatici, calanId === sarki.id);
    dokunuslar.current.push(z);
    // anlık geri bildirim: en yakın hedefe göre
    let en = Infinity;
    for (const h of hedefler) if (Math.abs(z - h) < Math.abs(en)) en = z - h;
    const ms = Math.round(en * 1000);
    if (Math.abs(en) <= PENCERE) {
      setGeriBildirim({ yazi: Math.abs(ms) < 40 ? 'Tam isabet!' : ms > 0 ? `${ms} ms geç` : `${-ms} ms erken`, iyi: true, zaman: Date.now() });
    } else {
      setGeriBildirim({ yazi: 'Vuruş yok', iyi: false, zaman: Date.now() });
    }
  };

  const ozet = useMemo(() => MODLAR.map((m) => {
    const l = gecmis.filter((g) => g.mod === m.anahtar && (g.hedefTur ?? 'kick') === hedefTur);
    const ort = (f: (s: Sonuc) => number) => (l.length ? l.reduce((a, s) => a + f(s), 0) / l.length : 0);
    return { ...m, n: l.length, oran: ort((s) => s.oran), sapma: ort((s) => Math.abs(s.sapmaMs)), tutarlilik: ort((s) => s.tutarlilikMs) };
  }), [gecmis, hedefTur]);

  const paylas = () => {
    const satirlar = ['tarih;sarki;sanatci;kosul;hedef_katman;hedef_sayisi;isabet;oran;ort_sapma_ms;tutarlilik_ms;fazla_dokunus',
      ...gecmis.map((g) => [g.tarih, g.sarki, g.sanatci, g.mod, g.hedefTur ?? 'kick', g.hedef, g.isabet, g.oran.toFixed(3), g.sapmaMs, g.tutarlilikMs, g.fazlaDokunus].join(';'))];
    Share.share({ message: satirlar.join('\n') }).catch(() => {});
  };

  const gorselVar = mod !== 'titresim';
  const gbTaze = geriBildirim && Date.now() - geriBildirim.zaman < 700;

  return (
    <View style={{ gap: 12 }}>
      <View style={st.kart}>
        <Text style={st.baslik}>🎯 Ritmi yakala</Text>
        <Text style={st.alt}>Şarkı çalarken <Text style={{ color: '#fff', fontWeight: '800' }}>{HEDEFLER.find((h) => h.anahtar === hedefTur)!.aciklama}</Text> birlikte büyük düğmeye dokun. ±200 ms içindeki dokunuşlar isabet sayılır.</Text>
        <Text style={[st.alt, { color: '#fff', fontWeight: '800', marginTop: 4 }]}>Neye dokunacaksın?</Text>
        <View style={st.modlar}>
          {HEDEFLER.map((h) => (
            <Cip key={h.anahtar} yazi={yeterli(h.anahtar) ? h.ad : `${h.ad} (bu şarkıda az)`} secili={hedefTur === h.anahtar}
              onPress={() => durum !== 'oynuyor' && yeterli(h.anahtar) && setHedefTur(h.anahtar)} />
          ))}
        </View>
        <Text style={[st.alt, { color: '#fff', fontWeight: '800', marginTop: 4 }]}>Nasıl hissedeceksin?</Text>
        <View style={st.modlar}>
          {MODLAR.map((m) => (
            <Cip key={m.anahtar} yazi={m.ad} secili={mod === m.anahtar} onPress={() => durum !== 'oynuyor' && setMod(m.anahtar)} />
          ))}
        </View>
        <Text style={st.alt}>{MODLAR.find((m) => m.anahtar === mod)!.aciklama}</Text>
      </View>

      {gorselVar && durum === 'oynuyor' ? (
        <View style={st.kart}>
          <Seritler kayit={seritKaydi} t={t} genislik={genislik - 28} katmanlar={{ kick: true, tiz: false, bas: false }} />
        </View>
      ) : null}

      {/* Dokunuş, parmağın ekrana DEĞDİĞİ ilk anda yakalanır (ölçüm hassasiyeti için) */}
      <View
        onStartShouldSetResponder={() => durum === 'oynuyor'}
        onResponderGrant={dokun}
        onResponderTerminationRequest={() => true}
        style={[st.ped, { height: genislik * 0.62 },
          durum === 'oynuyor' && gorselVar && { backgroundColor: `rgba(255,106,136,${0.12 + 0.55 * flas.current})` },
          gbTaze && { borderColor: geriBildirim!.iyi ? '#06d6a0' : '#ff5e57' }]}>
        {durum === 'oynuyor' ? (
          <>
            <Text style={st.pedYazi}>DOKUN</Text>
            {gbTaze ? <Text style={[st.gb, { color: geriBildirim!.iyi ? '#06d6a0' : '#ff8a80' }]}>{geriBildirim!.yazi}</Text> : null}
            <Text style={st.pedAlt}>{Math.max(0, 30 - t).toFixed(0)} sn kaldı · {dokunuslar.current.length} dokunuş</Text>
          </>
        ) : (
          <Pressable onPress={basla} style={{ borderRadius: 40, overflow: 'hidden' }}>
            <LinearGradient colors={DEGRADE} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={st.basla}>
              <Text style={st.baslaYazi}>{durum === 'bitti' ? '↻ Tekrar oyna' : '▶ Başla'}</Text>
            </LinearGradient>
          </Pressable>
        )}
      </View>
      {durum === 'oynuyor' ? (
        <Pressable onPress={() => bitir(enSonT.current)} style={st.durdurBtn}><Text style={st.durdurYazi}>Bitir</Text></Pressable>
      ) : null}

      {sonSonuc ? (
        <View style={[st.kart, { borderColor: R.turkuaz }]}>
          <Text style={st.baslik}>Sonuç</Text>
          <View style={st.sonucSatir}>
            <Kutu deger={`%${Math.round(sonSonuc.oran * 100)}`} ad="isabet" />
            <Kutu deger={`${sonSonuc.sapmaMs > 0 ? '+' : ''}${sonSonuc.sapmaMs}`} ad="ort. sapma (ms)" />
            <Kutu deger={`${sonSonuc.tutarlilikMs}`} ad="tutarlılık (ms)" />
          </View>
          <Text style={st.alt}>{sonSonuc.hedef} vuruştan {sonSonuc.isabet} tanesini yakaladın. {sonSonuc.sapmaMs > 30 ? 'Genelde biraz geç kalıyorsun.' : sonSonuc.sapmaMs < -30 ? 'Genelde biraz erken davranıyorsun.' : 'Zamanlaman çok iyi.'} Tutarlılık değeri küçüldükçe ritmin daha düzenli.</Text>
        </View>
      ) : null}

      <View style={st.kart}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Text style={st.baslik}>📊 Koşullara göre karşılaştırma</Text>
          {gecmis.length ? <Pressable onPress={paylas}><Text style={st.paylas}>Paylaş (CSV)</Text></Pressable> : null}
        </View>
        <Text style={st.alt}>Hedef: {HEDEFLER.find((h) => h.anahtar === hedefTur)!.ad}. Deney için: aynı kişi aynı şarkıyı üç koşulda da oynasın. Titreşim yardımcı oluyorsa "Sadece titreşim" ve "İkisi" satırlarının isabeti daha yüksek çıkar.</Text>
        <View style={st.tablo}>
          <View style={st.tabloSatir}>
            {['Koşul', 'Oyun', 'İsabet', 'Sapma', 'Tutarlılık'].map((b, i) => <Text key={b} style={[st.tabloBaslik, i === 0 && { flex: 2 }]}>{b}</Text>)}
          </View>
          {ozet.map((o) => (
            <View key={o.anahtar} style={st.tabloSatir}>
              <Text style={[st.tabloHucre, { flex: 2 }]}>{o.ad}</Text>
              <Text style={st.tabloHucre}>{o.n}</Text>
              <Text style={[st.tabloHucre, { color: R.turkuaz, fontWeight: '800' }]}>{o.n ? `%${Math.round(o.oran * 100)}` : '-'}</Text>
              <Text style={st.tabloHucre}>{o.n ? `${Math.round(o.sapma)} ms` : '-'}</Text>
              <Text style={st.tabloHucre}>{o.n ? `${Math.round(o.tutarlilik)} ms` : '-'}</Text>
            </View>
          ))}
        </View>
        {gecmis.length ? (
          <Pressable onPress={() => { setGecmis([]); sonuclariYaz([]); }}><Text style={[st.alt, { textAlign: 'right', marginTop: 8 }]}>Sonuçları sıfırla</Text></Pressable>
        ) : null}
      </View>
    </View>
  );
}

function Kutu({ deger, ad }: { deger: string; ad: string }) {
  return (
    <View style={st.kutu}>
      <Text style={st.kutuDeger}>{deger}</Text>
      <Text style={st.kutuAd}>{ad}</Text>
    </View>
  );
}

const st = StyleSheet.create({
  kart: { padding: 14, borderRadius: 18, backgroundColor: R.kart, borderWidth: 1, borderColor: R.kartCizgi, gap: 6 },
  baslik: { color: '#fff', fontWeight: '800', fontSize: 16 },
  alt: { color: R.soluk, fontSize: 12.5, lineHeight: 17 },
  modlar: { flexDirection: 'row', flexWrap: 'wrap', gap: 7, marginVertical: 4 },
  ped: { borderRadius: 28, borderWidth: 3, borderColor: R.kartCizgi, backgroundColor: 'rgba(255,255,255,0.05)', alignItems: 'center', justifyContent: 'center', gap: 6 },
  pedYazi: { color: '#fff', fontSize: 34, fontWeight: '900', letterSpacing: 2 },
  pedAlt: { color: R.soluk, fontSize: 13 },
  gb: { fontSize: 20, fontWeight: '900' },
  basla: { paddingHorizontal: 34, paddingVertical: 16 },
  baslaYazi: { color: '#fff', fontSize: 20, fontWeight: '900' },
  durdurBtn: { alignSelf: 'center', paddingHorizontal: 18, paddingVertical: 8, borderRadius: 99, backgroundColor: 'rgba(255,255,255,0.1)' },
  durdurYazi: { color: '#fff', fontWeight: '700' },
  sonucSatir: { flexDirection: 'row', gap: 8, marginVertical: 4 },
  kutu: { flex: 1, backgroundColor: 'rgba(255,255,255,0.06)', borderRadius: 14, padding: 10, alignItems: 'center' },
  kutuDeger: { color: '#fff', fontSize: 22, fontWeight: '900' },
  kutuAd: { color: R.soluk, fontSize: 11, marginTop: 2, textAlign: 'center' },
  paylas: { color: R.turkuaz, fontWeight: '700', fontSize: 13 },
  tablo: { marginTop: 8, borderRadius: 12, overflow: 'hidden', borderWidth: 1, borderColor: R.kartCizgi },
  tabloSatir: { flexDirection: 'row', paddingVertical: 8, paddingHorizontal: 8, borderBottomWidth: 1, borderBottomColor: R.kartCizgi },
  tabloBaslik: { flex: 1, color: R.cokSoluk, fontSize: 11, fontWeight: '700' },
  tabloHucre: { flex: 1, color: R.yazi, fontSize: 12 },
});
