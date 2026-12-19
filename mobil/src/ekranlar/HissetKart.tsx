// HissetKart.tsx: Hisset > 🌈 Gör modu. Web uygulamasındaki "🌈 Hisset" sekmesinin (hisset.html) mobil karşılığı.
//
//   - Bas / Vokal-Orta / Tiz göstergeleri (yüzde + ince çubuk)
//   - Arkada parlayan üç dalga (her bant bir dalga, yüksekliği o bandın gücü)
//   - Ortada atan renkli ışık: büyüklüğü enerji, her vuruşta parlar ve telefon titrer
//   - Ruh hali etiketi + o an öne çıkan ses
//   - O an söylenen söz satırı (rengi o an öne çıkan sesin rengi)
//
// Web'den farkı: bantlar bilgisayarda hazırlanan hisset.bin'deki 32 bantlı spektrogramdan
// hesaplanır (telefonda librosa yok). Mobilde ayrıca "Gör & Hisset" sekmesi var.

import React, { memo, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Switch, Text, View, useWindowDimensions } from 'react-native';
import Svg, { Circle, Defs, Path, RadialGradient, Stop } from 'react-native-svg';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useIlerleme, useOynatici, useSecim } from '../durum';
import { OZELLIKLER, Sarki } from '../veri';
import { R } from '../tema';
import { HataSeridi, OynatButonu } from '../bilesenler/ortak';
import { SeciliCubuk } from '../bilesenler/SeciliCubuk';
import { Guc, kickTitret } from '../titresim';
import { HissetKaydi, SPEK_ADIM, SPEK_BANT, SPEK_KARE, bantHz, egriDeger, useHissetKaydi } from '../hisset/kayit';
import { OlayIsaretcisi, ZamanTahmini } from '../hisset/zaman';
import { aktifSatir, useSozler } from '../hisset/sozler';
import { Bant, Dalgalar, Isik, PEMBE, SARI, TURKUAZ, rgb } from '../bilesenler/muzikGorsel';

// Web'deki bant renkleri
/** Web'deki ruh_hali(): enerji, parlaklık ve bas oranının yüzdelik sırası + tempo */
export function ruhHali(s: Sarki) {
  const p = (ad: string) => (s.p[OZELLIKLER.indexOf(ad)] ?? 50) / 100;
  const tempo = s.f.tempo;
  if (p('enerji') > 0.6 && tempo >= 115) return '🔥 Enerjik & Coşkulu';
  if (p('enerji') < 0.4 && tempo < 100) return '🌊 Hüzünlü & Derin';
  if (p('bas_orani') > 0.6) return '🥁 Güçlü & Ritmik';
  if (p('parlaklik') > 0.6) return '✨ Parlak & Neşeli';
  return '🍃 Sakin & Akıcı';
}

/** Spektrogramdan bas (<250 Hz), orta (250-4000 Hz), tiz (>4000 Hz) güç eğrileri, her biri 0..1.
 *  Web'deki gibi: bandın gücü (genliklerin karesinin toplamının kökü), şarkıdaki en yüksek değere bölünür. */
function bantEgrileri(k: HissetKaydi) {
  const bant = Array.from({ length: SPEK_BANT }, (_, b) => bantHz(b));
  const hesapla = (alt: number, ust: number) => {
    const e = new Float32Array(SPEK_KARE);
    let enBuyuk = 1e-9;
    for (let kare = 0; kare < SPEK_KARE; kare++) {
      let toplam = 0;
      for (let b = 0; b < SPEK_BANT; b++) {
        if (bant[b] < alt || bant[b] >= ust) continue;
        const db = (k.spek[kare * SPEK_BANT + b] / 15) * 50 - 50;   // son 50 dB
        toplam += 10 ** (db / 10);                                   // güç
      }
      e[kare] = Math.sqrt(toplam);
      enBuyuk = Math.max(enBuyuk, e[kare]);
    }
    for (let i = 0; i < SPEK_KARE; i++) e[i] /= enBuyuk;
    return e;
  };
  return { bas: hesapla(0, 250), orta: hesapla(250, 4000), tiz: hesapla(4000, 1e9) };
}
const egriOku = (e: Float32Array, t: number) => {
  const k = t / SPEK_ADIM, i0 = Math.max(0, Math.min(Math.floor(k), SPEK_KARE - 1)), i1 = Math.min(i0 + 1, SPEK_KARE - 1);
  const a = Math.max(0, Math.min(1, k - i0));
  return e[i0] * (1 - a) + e[i1] * a;
};

type An = { t: number; bas: number; orta: number; tiz: number; enerji: number; flas: number; faz: number; oynuyor: boolean };

/** Hisset > Gör modu: web'deki görsel müzik kartı */
export function GorselKart({ sarki, kayit, genislik, aktif, titresim, guc = 'orta' }: { sarki: Sarki; kayit: HissetKaydi; genislik: number; aktif: boolean; titresim: boolean; guc?: Guc }) {
  const { oynatici, calanId } = useOynatici();
  const egriler = useMemo(() => bantEgrileri(kayit), [kayit]);
  const ruh = useMemo(() => ruhHali(sarki), [sarki]);
  const [an, setAn] = useState<An>({ t: 0, bas: 0, orta: 0, tiz: 0, enerji: 0, flas: 0, faz: 0, oynuyor: false });
  const titresimRef = useRef({ titresim, guc });
  titresimRef.current = { titresim, guc };

  // Çizim döngüsü: değerler aniden zıplamasın diye yavaşça hedefe yaklaşır (web'deki yumuşatma)
  useEffect(() => {
    if (!aktif) return;
    let canli = true;
    const zaman = new ZamanTahmini();
    const vurus = new OlayIsaretcisi(kayit.vurus);
    const d = { bas: 0, orta: 0, tiz: 0, enerji: 0, flas: 0, faz: 0 };
    let son = 0;
    const dongu = () => {
      if (!canli) return;
      const { t, oynuyor, simdi } = zaman.oku(oynatici, calanId === sarki.id);
      const dt = son ? Math.min(0.1, (simdi - son) / 1000) : 1 / 60;
      son = simdi;
      const k = 1 - Math.pow(0.8, dt * 60);       // 60 fps'te 0.2
      const hedef = oynuyor ? 1 : 0.15;
      d.bas += (egriOku(egriler.bas, t) * hedef - d.bas) * k;
      d.orta += (egriOku(egriler.orta, t) * hedef - d.orta) * k;
      d.tiz += (egriOku(egriler.tiz, t) * hedef - d.tiz) * k;
      d.enerji += (egriDeger(kayit.guc, t) * hedef - d.enerji) * k;
      const yeni = vurus.ilerle(t, 0.12);
      if (oynuyor && yeni.length) {
        d.flas = 1;
        if (titresimRef.current.titresim) kickTitret(0.5, titresimRef.current.guc);
      }
      d.flas *= Math.pow(0.9, dt * 60);
      if (oynuyor) d.faz += (0.03 + 0.05 * d.enerji) * dt * 60;
      setAn({ t, oynuyor, ...d });
      setTimeout(() => requestAnimationFrame(dongu), 28);   // ~30 kare/sn: telefonu yormasın
    };
    requestAnimationFrame(dongu);
    return () => { canli = false; };
  }, [aktif, kayit, egriler, oynatici, calanId, sarki.id]);

  const renk = an.bas >= an.orta && an.bas >= an.tiz ? PEMBE : an.orta >= an.tiz ? SARI : TURKUAZ;
  const simdi = !an.oynuyor ? "▶ Oynat'a bas"
    : renk === PEMBE ? 'Davul ve bas öne çıkıyor'
    : renk === SARI ? 'Vokal ve melodi öne çıkıyor'
    : 'Ziller ve ince sesler öne çıkıyor';
  const [yukseklik, setYukseklik] = useState(genislik * 1.2);

  return (
    <>
      <View style={st.kart} onLayout={(e) => setYukseklik(e.nativeEvent.layout.height)}>
        <Isik genislik={genislik} yukseklik={yukseklik} renk={renk} enerji={an.enerji} flas={an.flas} />
        {/* Başlık */}
        <View style={st.baslik}>
          <View style={[st.ikon, { borderColor: rgb(renk), shadowColor: rgb(renk), shadowRadius: 8 + 18 * an.flas }]}>
            <Text style={{ color: '#fff', fontSize: 22 }}>♫</Text>
          </View>
          <View style={{ flex: 1 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', columnGap: 8, rowGap: 2 }}>
              <Text style={st.kartAd} numberOfLines={1}>Ses İzi</Text>
              <Text style={st.rozet}>GÖRSEL MÜZİK</Text>
            </View>
            <Text style={st.kartAlt}>Frekans & Duygu Tercümanı</Text>
          </View>
          <Text style={st.tempo}>♩ {Math.round(sarki.f.tempo)} BPM</Text>
        </View>

        {/* Bas / Vokal-Orta / Tiz */}
        <View style={st.bantlar}>
          <Bant ad="Bas" renk={PEMBE} deger={an.bas} degrade={['#7c3aed', '#ec4899']} />
          <View style={st.ayrac} />
          <Bant ad="Vokal / Orta" renk={SARI} deger={an.orta} degrade={['#a3e635', '#fbbf24']} />
          <View style={st.ayrac} />
          <Bant ad="Tiz / Zil" renk={TURKUAZ} deger={an.tiz} degrade={['#3b82f6', '#22d3ee']} />
        </View>

        <Dalgalar genislik={genislik} bas={an.bas} orta={an.orta} tiz={an.tiz} faz={an.faz} />

        <View style={st.ruh}>
          <Text style={st.ruhYazi} numberOfLines={2}>
            <Text style={{ fontWeight: '800', fontSize: 15.5 }}>{ruh}</Text>
            <Text style={{ opacity: 0.35 }}>{'  |  '}</Text>
            <Text style={{ opacity: 0.75 }}>{simdi}</Text>
          </Text>
        </View>

        <SozSatiri sarki={sarki} kayit={kayit} t={an.t} renk={renk} flas={an.flas} aktif={aktif} />
      </View>
      <Oynatici sarki={sarki} />
      <SozAyari sarki={sarki} kayit={kayit} t={an.t} aktif={aktif} />
    </>
  );
}

function SozSatiri({ sarki, kayit, t, renk, flas, aktif }: { sarki: Sarki; kayit: HissetKaydi; t: number; renk: number[]; flas: number; aktif: boolean }) {
  const d = useSozler(sarki, kayit, aktif);
  if (d.durum !== 'hazir' || !d.sozler.senkron?.length) {
    return (
      <Text style={st.sozBilgi}>
        {d.durum === 'yukleniyor' ? 'Sözler aranıyor…'
          : d.durum === 'hazir' ? '📝 Bu şarkının zamanlı sözü yok, sözler Keşfet sekmesinde.'
          : d.durum === 'hata' ? '📝 Söz servisine bağlanılamadı.' : '📝 Bu şarkının sözü bulunamadı.'}
      </Text>
    );
  }
  if (!d.kesin) {
    return (
      <Text style={st.sozBilgi}>
        📝 Sözler bu şarkıda henüz eşlenmedi. Şarkıyı çal, aşağıdaki listede o an söylenen satıra bir kez dokun; telefon hatırlar.
      </Text>
    );
  }
  const satirlar = d.sozler.senkron;
  const i = aktifSatir(satirlar, d.ofset, t);
  return (
    <View style={st.soz}>
      <Text style={[st.simdiki, { color: rgb(renk), transform: [{ scale: 1 + 0.08 * flas }] }]} numberOfLines={3}>
        {i >= 0 ? satirlar[i].metin : ''}
      </Text>
      <Text style={st.sonraki} numberOfLines={2}>{i + 1 < satirlar.length ? satirlar[i + 1].metin : ''}</Text>
    </View>
  );
}

/** Web'deki <audio controls> yerine: oynat butonu + ilerleme çubuğu */
function Oynatici({ sarki }: { sarki: Sarki }) {
  const { calanId } = useOynatici();
  const ilerleme = useIlerleme();
  const oran = calanId === sarki.id ? ilerleme : 0;
  const sn = Math.floor(oran * 30);
  return (
    <View style={st.oynatici}>
      <OynatButonu sarki={sarki} boyut={44} degrade />
      <View style={{ flex: 1, gap: 6 }}>
        <View style={st.ilerleme}><View style={{ height: '100%', width: `${oran * 100}%`, backgroundColor: R.turkuaz, borderRadius: 3 }} /></View>
        <Text style={st.zaman}>0:{String(sn).padStart(2, '0')} / 0:30 · Deezer önizlemesi</Text>
      </View>
    </View>
  );
}

const sure = (sn: number) => `${Math.floor(sn / 60)}:${String(Math.floor(sn % 60)).padStart(2, '0')}`;

/** "📝 Sözler kaymışsa buradan ayarla": o an söylenen satıra dokununca eşleme oraya kayar */
function SozAyari({ sarki, kayit, t, aktif }: { sarki: Sarki; kayit: HissetKaydi; t: number; aktif: boolean }) {
  const d = useSozler(sarki, kayit, aktif);
  const [acik, setAcik] = useState<boolean | null>(null);
  if (d.durum !== 'hazir' || !d.sozler.senkron?.length) return null;
  const gorunur = acik ?? !d.kesin;           // eşleme yoksa liste kendiliğinden açık gelir
  const satirlar = d.sozler.senkron;
  const i = aktifSatir(satirlar, d.ofset, t);
  return (
    <View style={st.ayarKutu}>
      <Pressable onPress={() => setAcik(!gorunur)} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <Ionicons name={gorunur ? 'chevron-down' : 'chevron-forward'} size={16} color={R.soluk} />
        <Text style={st.ayarBaslik}>{d.kesin ? '📝 Sözler kaymışsa buradan ayarla' : '📝 Sözleri eşle: o an söylenen satıra dokun'}</Text>
      </Pressable>
      {gorunur ? (
        <>
          <View style={st.ayarSatir}>
            <Text style={[st.ayarYazi, { flex: 1 }]}>
              Önizleme şarkının {sure(Math.max(0, d.ofset))} anından başlıyor
              {d.yontem === 'ses' ? ' (ses tanıma ile eşlendi)' : d.yontem === 'elle' ? ' (elle ayarlandı, telefonda kayıtlı)' : ' (tahmini, güvenilir değil)'}.
              Şarkıyı oynat, o an söylenen satıra dokun.
            </Text>
            <Pressable onPress={() => d.ofsetDegistir(-1)} style={st.dugme}><Text style={st.dugmeYazi}>−1 sn</Text></Pressable>
            <Pressable onPress={() => d.ofsetDegistir(1)} style={st.dugme}><Text style={st.dugmeYazi}>+1 sn</Text></Pressable>
          </View>
          <ScrollView style={st.liste} nestedScrollEnabled>
            {satirlar.map((s, k) => (
              <Pressable key={k} onPress={() => d.ofsetAyarla(s.t - t)} style={[st.listeSatir, k === i && st.listeAktif]}>
                <Text style={[st.ayarYazi, k === i && { fontWeight: '800', color: '#fff' }]}>
                  <Text style={{ opacity: 0.5 }}>{sure(s.t)}  </Text>{s.metin || '♪'}
                </Text>
              </Pressable>
            ))}
          </ScrollView>
          <Pressable onPress={d.sifirla}><Text style={[st.ayarYazi, { color: R.turkuaz, marginTop: 6 }]}>Eşlemeyi sıfırla</Text></Pressable>
        </>
      ) : null}
    </View>
  );
}

const st = StyleSheet.create({
  icerik: { padding: 16, paddingBottom: 40, width: '100%', maxWidth: 560, alignSelf: 'center' },
  ekranBaslik: { color: '#fff', fontSize: 28, fontWeight: '900', letterSpacing: -0.6 },
  aciklama: { color: R.soluk, fontSize: 13, lineHeight: 18, marginTop: 4, marginBottom: 12 },
  bos: { alignItems: 'center', gap: 10, padding: 30, borderRadius: 26, backgroundColor: '#0b0816' },
  kart: { borderRadius: 26, overflow: 'hidden', backgroundColor: '#0b0816', padding: 16, paddingBottom: 18 },
  baslik: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  ikon: { width: 48, height: 48, borderRadius: 15, backgroundColor: '#111', borderWidth: 2, alignItems: 'center', justifyContent: 'center',
    shadowOpacity: 0.8, shadowOffset: { width: 0, height: 0 }, elevation: 6 },
  kartAd: { color: '#fff', fontSize: 20, fontWeight: '800', letterSpacing: 0.4 },
  rozet: { color: '#22d3ee', backgroundColor: 'rgba(34,211,238,0.12)', fontSize: 9.5, fontWeight: '800', letterSpacing: 1, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 99, overflow: 'hidden' },
  kartAlt: { color: 'rgba(255,255,255,0.6)', fontSize: 12.5, marginTop: 1 },
  tempo: { color: '#fff', fontWeight: '800', fontSize: 12.5, backgroundColor: 'rgba(255,255,255,0.07)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)', borderRadius: 99, paddingHorizontal: 10, paddingVertical: 5, overflow: 'hidden' },
  bantlar: { flexDirection: 'row', marginTop: 16, paddingVertical: 12, paddingHorizontal: 8, backgroundColor: 'rgba(10,8,20,0.65)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)', borderRadius: 18 },
  bant: { flex: 1, alignItems: 'center', gap: 5, paddingHorizontal: 4 },
  daire: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  yuzde: { fontWeight: '800', fontSize: 14 },
  bantAd: { color: '#fff', fontWeight: '700', fontSize: 12.5 },
  cubuk: { alignSelf: 'stretch', height: 7, borderRadius: 9, backgroundColor: 'rgba(255,255,255,0.12)', overflow: 'hidden' },
  ayrac: { width: 1, backgroundColor: 'rgba(255,255,255,0.12)' },
  ruh: { alignSelf: 'center', backgroundColor: 'rgba(10,8,20,0.7)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)', borderRadius: 99, paddingHorizontal: 16, paddingVertical: 8, maxWidth: '100%' },
  ruhYazi: { color: '#fff', fontSize: 13.5, textAlign: 'center' },
  soz: { alignItems: 'center', marginTop: 16, minHeight: 64, gap: 4 },
  simdiki: { fontSize: 23, fontWeight: '900', textAlign: 'center', textShadowColor: 'rgba(0,0,0,0.9)', textShadowRadius: 14 },
  sonraki: { color: 'rgba(255,255,255,0.45)', fontSize: 14.5, textAlign: 'center' },
  sozBilgi: { color: 'rgba(255,255,255,0.55)', fontSize: 12.5, textAlign: 'center', marginTop: 16 },
  oynatici: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 12, padding: 10, borderRadius: 18, backgroundColor: R.kart, borderWidth: 1, borderColor: R.kartCizgi },
  ilerleme: { height: 5, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.12)', overflow: 'hidden' },
  zaman: { color: R.soluk, fontSize: 11.5 },
  ayarKutu: { marginTop: 10, padding: 12, borderRadius: 16, backgroundColor: 'rgba(255,255,255,0.04)', borderWidth: 1, borderColor: R.kartCizgi },
  ayarBaslik: { color: R.soluk, fontSize: 13.5, fontWeight: '700' },
  ayarSatir: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 10 },
  ayarYazi: { color: 'rgba(244,242,255,0.85)', fontSize: 13, lineHeight: 18 },
  dugme: { backgroundColor: '#2d2560', borderWidth: 1, borderColor: '#6c5ce7', borderRadius: 8, paddingHorizontal: 9, paddingVertical: 5 },
  dugmeYazi: { color: '#fff', fontSize: 12.5, fontWeight: '700' },
  liste: { maxHeight: 200, marginTop: 10, backgroundColor: 'rgba(255,255,255,0.05)', borderRadius: 12, padding: 6 },
  listeSatir: { paddingHorizontal: 8, paddingVertical: 5, borderRadius: 6 },
  listeAktif: { backgroundColor: 'rgba(168,85,247,0.35)' },
  anahtar: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 12, padding: 12, borderRadius: 18, backgroundColor: R.kart, borderWidth: 1, borderColor: R.kartCizgi },
  anahtarAd: { color: R.yazi, fontWeight: '700', fontSize: 14.5 },
  anahtarAlt: { color: R.soluk, fontSize: 12, marginTop: 2, lineHeight: 16 },
});
