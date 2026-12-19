// OrtamModu.tsx: 🎤 Ortamı hisset
// Düğünde, kafede, konserde, okul töreninde çalan müziği telefon mikrofonuyla dinler:
//   - Bas / Vokal / Tiz göstergeleri ve dalgalar (Hisset kartıyla aynı görünüm)
//   - Her vuruşta titreşim + ışık, tahmini tempo
//   - "Müzik başladı / sustu / ritim hızlandı / ses yükseliyor" altyazıları
//   - Çalan şarkı biliniyorsa (ör. yanındaki biri söylerse) sözleri ekranda akar
// Ses KAYDEDİLMEZ: mikrofon verisi telefonda anlık çözümlenip atılır.

import React, { useEffect, useRef, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Switch, Text, View, useWindowDimensions } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { useOynatici } from '../durum';
import { Sarki } from '../veri';
import { ARKA_DEGRADE, DEGRADE, R } from '../tema';
import { Cip } from '../bilesenler/ortak';
import { SarkiSecici } from '../bilesenler/SarkiSecici';
import { GUCLER, Guc, kickTitret } from '../titresim';
import { Bant, Dalgalar, Isik, PEMBE, SARI, TURKUAZ, rgb } from '../bilesenler/muzikGorsel';
import { Sozler, SozSatiri, sozleriGetir } from '../hisset/sozler';
import { Olay, OrtamAnalizci } from './analiz';
import { BaslatSonucu, useMikrofon } from './mikrofon';

type An = { bas: number; orta: number; tiz: number; enerji: number; flas: number; faz: number; tempo: number | null; muzik: boolean; sinyal: boolean };
const BOS: An = { bas: 0, orta: 0, tiz: 0, enerji: 0, flas: 0, faz: 0, tempo: null, muzik: false, sinyal: false };
const EN_AZ_CAKMA_ARASI = 340;   // saniyede en fazla ~3 parlama (WCAG 2.3.1, ışığa duyarlı epilepsi)

export function OrtamModu({ acik, kapat }: { acik: boolean; kapat: () => void }) {
  return (
    <Modal visible={acik} animationType="slide" onRequestClose={kapat} statusBarTranslucent>
      {acik ? <Icerik kapat={kapat} /> : null}
    </Modal>
  );
}

function Icerik({ kapat }: { kapat: () => void }) {
  const { width } = useWindowDimensions();
  const G = Math.min(width, 560) - 32;
  const ust = useSafeAreaInsets().top;
  const { durdur: muzikDurdur } = useOynatici();

  const analizci = useRef(new OrtamAnalizci()).current;
  const mikrofon = useMikrofon((veri, sr) => analizci.pcm(veri, sr));
  const [durum, setDurum] = useState<'bekliyor' | 'dinliyor' | BaslatSonucu>('bekliyor');
  const [an, setAn] = useState<An>(BOS);
  const [olaylar, setOlaylar] = useState<Olay[]>([]);
  const [titresim, setTitresim] = useState(true);
  const [guc, setGuc] = useState<Guc>('orta');
  const [parlama, setParlama] = useState(false);
  const [cakma, setCakma] = useState(0);
  const ayar = useRef({ titresim, guc, parlama });
  ayar.current = { titresim, guc, parlama };

  // vuruş -> titreşim (+ isteğe bağlı tam ekran parlama), olay -> altyazı
  useEffect(() => {
    let sonCakma = 0;
    analizci.onVurus = (g) => {
      const a = ayar.current;
      if (a.titresim) kickTitret(g, a.guc);
      const simdi = Date.now();
      if (a.parlama && simdi - sonCakma >= EN_AZ_CAKMA_ARASI) { sonCakma = simdi; setCakma(simdi); }
    };
    analizci.onOlay = (o) => setOlaylar((l) => [o, ...l].slice(0, 4));
  }, [analizci]);

  // ekran döngüsü (~30 kare/sn)
  useEffect(() => {
    if (durum !== 'dinliyor') return;
    let canli = true, faz = 0, son = Date.now();
    const dongu = () => {
      if (!canli) return;
      const simdi = Date.now(), dt = Math.min(0.1, (simdi - son) / 1000);
      son = simdi;
      faz += (0.03 + 0.05 * analizci.enerji) * dt * 60;
      const flas = Math.max(0, 1 - (simdi - analizci.sonVurus) / 250);
      setAn({ bas: analizci.bas, orta: analizci.orta, tiz: analizci.tiz, enerji: analizci.enerji, flas, faz,
        tempo: analizci.tempo, muzik: analizci.muzik, sinyal: analizci.db > -90 });
      setTimeout(() => requestAnimationFrame(dongu), 28);
    };
    requestAnimationFrame(dongu);
    return () => { canli = false; };
  }, [durum, analizci]);

  // kapanınca mikrofonu ve ekran açık tutmayı bırak
  const durdurRef = useRef(mikrofon.durdur);
  durdurRef.current = mikrofon.durdur;
  useEffect(() => () => { durdurRef.current(); deactivateKeepAwake('ortam').catch(() => {}); }, []);

  const baslat = async () => {
    muzikDurdur();                      // uygulama kendi çaldığını duymasın
    const s = await mikrofon.baslat();
    if (s === 'tamam') {
      setDurum('dinliyor');
      activateKeepAwakeAsync('ortam').catch(() => {});
    } else setDurum(s);
  };
  const bitir = () => {
    mikrofon.durdur();
    deactivateKeepAwake('ortam').catch(() => {});
    setDurum('bekliyor'); setAn(BOS); setOlaylar([]);
  };

  const renk = an.bas >= an.orta && an.bas >= an.tiz ? PEMBE : an.orta >= an.tiz ? SARI : TURKUAZ;
  const cakmaOpak = parlama && cakma ? Math.max(0, 1 - (Date.now() - cakma) / 220) * 0.55 : 0;
  const [kartY, setKartY] = useState(G);

  return (
    <LinearGradient colors={ARKA_DEGRADE} locations={[0, 0.5, 1]} start={{ x: 0, y: 0 }} end={{ x: 0.6, y: 1 }} style={{ flex: 1 }}>
      {cakmaOpak > 0 ? <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: rgb(renk), opacity: cakmaOpak, zIndex: 5 }]} /> : null}
      <ScrollView contentContainerStyle={[st.icerik, { paddingTop: ust + 12 }]} showsVerticalScrollIndicator={false}>
        <View style={st.ustSatir}>
          <View style={{ flex: 1 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Text style={st.baslik}>🎤 Ortamı hisset</Text>
              <Text style={st.rozet}>CANLI</Text>
            </View>
            <Text style={st.aciklama}>Çevrende çalan müziği telefonun mikrofonuyla dinler; ritmi titreşimle, sesi renk ve dalgayla gösterir.</Text>
          </View>
          <Pressable onPress={kapat} hitSlop={12} style={st.kapat}><Ionicons name="close" size={22} color="#fff" /></Pressable>
        </View>

        {durum !== 'dinliyor' ? (
          <View style={st.baslatKart}>
            <View style={st.ikonBuyuk}><Ionicons name="mic" size={42} color="#fff" /></View>
            <Text style={st.baslatBaslik}>Düğün, kafe, konser, tören…</Text>
            <Text style={st.baslatYazi}>
              Nerede müzik çalıyorsa telefonu masaya koy ya da elinde tut. Davul vurduğunda telefon titrer, ekran o an öne çıkan sese göre renklenir; müzik başlayınca, susunca ya da hızlanınca yazıyla haber verir.
            </Text>
            <View style={st.gizlilik}>
              <Ionicons name="lock-closed" size={15} color={R.turkuaz} />
              <Text style={st.gizlilikYazi}>Ses kaydedilmez ve hiçbir yere gönderilmez; telefonda anlık işlenip atılır.</Text>
            </View>
            {durum === 'izin_yok' ? <Text style={st.uyari}>Mikrofon izni verilmedi. Telefon ayarlarından Expo Go / Ses İzi için mikrofona izin ver.</Text> : null}
            {durum === 'desteklenmiyor' ? <Text style={st.uyari}>Bu sürüm canlı mikrofon akışını desteklemiyor. Expo Go'yu güncelle (SDK 58) ya da uygulamanın APK'sını kullan.</Text> : null}
            {durum === 'hata' ? <Text style={st.uyari}>Mikrofon açılamadı. Başka bir uygulama (arama, ses kaydı) mikrofonu kullanıyor olabilir.</Text> : null}
            <Pressable onPress={baslat} style={{ borderRadius: 16, overflow: 'hidden', alignSelf: 'stretch', marginTop: 6 }}>
              <LinearGradient colors={DEGRADE} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={st.buyukBtn}>
                <Ionicons name="mic" size={20} color="#fff" />
                <Text style={st.buyukBtnYazi}>Dinlemeye başla</Text>
              </LinearGradient>
            </Pressable>
          </View>
        ) : (
          <>
            <View style={st.kart} onLayout={(e) => setKartY(e.nativeEvent.layout.height)}>
              <Isik genislik={G} yukseklik={kartY} renk={renk} enerji={an.enerji} flas={an.flas} />
              <View style={st.kartUst}>
                <View style={[st.mikIkon, { borderColor: rgb(renk), transform: [{ scale: 1 + 0.12 * an.flas }] }]}>
                  <Ionicons name="mic" size={22} color="#fff" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={st.kartAd}>{an.muzik ? 'Müzik çalıyor' : an.enerji > 0.15 ? 'Ses var, dinliyorum…' : 'Ortam sessiz'}</Text>
                  <Text style={st.kartAlt}>{an.muzik ? (an.tempo ? `Ritim ~${an.tempo} BPM · ${an.tempo < 90 ? 'yavaş' : an.tempo < 120 ? 'orta hızda' : 'hızlı'}` : 'Ritim aranıyor…') : 'Mikrofon açık'}</Text>
                </View>
                <View style={[st.canli, { opacity: 0.5 + 0.5 * an.flas }]}><View style={st.canliNokta} /><Text style={st.canliYazi}>CANLI</Text></View>
              </View>
              <View style={st.bantlar}>
                <Bant ad="Bas" renk={PEMBE} deger={an.bas} degrade={['#7c3aed', '#ec4899']} />
                <View style={st.ayrac} />
                <Bant ad="Vokal / Orta" renk={SARI} deger={an.orta} degrade={['#a3e635', '#fbbf24']} />
                <View style={st.ayrac} />
                <Bant ad="Tiz / Zil" renk={TURKUAZ} deger={an.tiz} degrade={['#3b82f6', '#22d3ee']} />
              </View>
              <Dalgalar genislik={G} bas={an.bas} orta={an.orta} tiz={an.tiz} faz={an.faz} />
              <View style={st.altyazilar}>
                {olaylar.length === 0 ? (
                  <Text style={st.altyaziBos}>Müzik algılanınca burada yazacak</Text>
                ) : olaylar.slice(0, 3).map((o, i) => (
                  <Text key={o.zaman + o.tur} style={[st.altyazi, i > 0 && st.altyaziEski]} numberOfLines={2}>
                    {o.emoji} {o.metin}
                  </Text>
                ))}
              </View>
              <CanliSozler />
            </View>

            <View style={st.ayarKart}>
              <View style={st.ayarSatir}>
                <Text style={{ fontSize: 18 }}>📳</Text>
                <Text style={st.ayarAd}>Vuruşta titreşim</Text>
                <Switch value={titresim} onValueChange={setTitresim} trackColor={{ true: R.mor }} />
              </View>
              {titresim ? (
                <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
                  {GUCLER.map((g) => <Cip key={g.anahtar} yazi={g.ad} secili={guc === g.anahtar} onPress={() => setGuc(g.anahtar)} />)}
                </View>
              ) : null}
              <View style={[st.ayarSatir, st.cizgi]}>
                <Text style={{ fontSize: 18 }}>💡</Text>
                <View style={{ flex: 1 }}>
                  <Text style={st.ayarAd}>Vuruşta tüm ekran parlasın</Text>
                  <Text style={st.ayarAlt}>Saniyede en fazla 3 parlama. Işığa duyarlı epilepsin varsa açma.</Text>
                </View>
                <Switch value={parlama} onValueChange={setParlama} trackColor={{ true: R.mor }} />
              </View>
            </View>

            <Pressable onPress={bitir} style={st.durdurBtn}>
              <Ionicons name="stop-circle" size={20} color="#fff" />
              <Text style={st.buyukBtnYazi}>Dinlemeyi durdur</Text>
            </Pressable>
          </>
        )}
        <Text style={st.dipnot}>
          Vuruşlar bas bandındaki ani enerji artışlarıyla (spektral akı) bulunur, eşik ortam gürültüsüne göre kendini ayarlar. Telefonu hoparlöre yaklaştırmak ve kılıfsız tutmak sonucu iyileştirir.
        </Text>
      </ScrollView>
    </LinearGradient>
  );
}

/** Çalan şarkı biliniyorsa sözleri gösterir. Zamanlama: "şimdi başladı" ya da o an söylenen satıra dokunma. */
function CanliSozler() {
  const [secici, setSecici] = useState(false);
  const [sarki, setSarki] = useState<Sarki | null>(null);
  const [soz, setSoz] = useState<Sozler | null | 'yukleniyor' | 'hata'>(null);
  const [capa, setCapa] = useState<{ gercek: number; sarkiT: number } | null>(null);   // gerçek zaman (ms) <-> şarkı saniyesi
  const [liste, setListe] = useState(false);
  const [, tik] = useState(0);

  useEffect(() => {
    if (!capa) return;
    const z = setInterval(() => tik((x) => x + 1), 200);
    return () => clearInterval(z);
  }, [capa]);

  const sec = (s: Sarki) => {
    setSarki(s); setCapa(null); setSoz('yukleniyor'); setListe(true);
    sozleriGetir(s).then((x) => setSoz(x)).catch(() => setSoz('hata'));
  };

  if (!sarki) {
    return (
      <>
        <Pressable onPress={() => setSecici(true)} style={st.sozBtn}>
          <Text style={{ fontSize: 16 }}>📝</Text>
          <View style={{ flex: 1 }}>
            <Text style={st.sozBtnAd}>Çalan şarkıyı biliyor musun?</Text>
            <Text style={st.sozBtnAlt}>Seç (ya da yanındakine sor), sözleri burada aksın.</Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={R.soluk} />
        </Pressable>
        <SarkiSecici acik={secici} kapat={() => setSecici(false)} secildi={(s) => { setSecici(false); sec(s); }} />
      </>
    );
  }

  const satirlar: SozSatiri[] | null = soz && typeof soz === 'object' ? soz.senkron : null;
  const t = capa ? capa.sarkiT + (Date.now() - capa.gercek) / 1000 : null;
  let i = -1;
  if (satirlar && t !== null) for (let k = 0; k < satirlar.length && satirlar[k].t <= t; k++) i = k;

  return (
    <View style={st.sozKutu}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Image source={sarki.kp} style={st.kapak} />
        <View style={{ flex: 1 }}>
          <Text style={st.sozBtnAd} numberOfLines={1}>{sarki.s}</Text>
          <Text style={st.sozBtnAlt} numberOfLines={1}>{sarki.a}</Text>
        </View>
        <Pressable onPress={() => { setSarki(null); setSoz(null); setCapa(null); }} hitSlop={8}><Ionicons name="close-circle" size={20} color={R.soluk} /></Pressable>
      </View>
      {soz === 'yukleniyor' ? <Text style={st.sozBtnAlt}>Sözler getiriliyor…</Text>
        : soz === 'hata' ? <Text style={st.sozBtnAlt}>Söz servisine bağlanılamadı.</Text>
        : !soz ? <Text style={st.sozBtnAlt}>Bu şarkının sözü bulunamadı.</Text>
        : !satirlar?.length ? (
          <ScrollView style={{ maxHeight: 220 }} nestedScrollEnabled><Text style={st.duz}>{soz.duz}</Text></ScrollView>
        ) : (
          <>
            {capa ? (
              <View style={{ alignItems: 'center', gap: 4, minHeight: 70, justifyContent: 'center' }}>
                <Text style={st.simdiki} numberOfLines={3}>{i >= 0 ? satirlar[i].metin || '♪' : '♪ ♪ ♪'}</Text>
                <Text style={st.sonraki} numberOfLines={2}>{i + 1 < satirlar.length ? satirlar[i + 1].metin : ''}</Text>
              </View>
            ) : (
              <Pressable onPress={() => { setCapa({ gercek: Date.now(), sarkiT: 0 }); setListe(false); }} style={st.basladiBtn}>
                <Ionicons name="play" size={16} color="#fff" />
                <Text style={st.basladiYazi}>Şarkı şimdi başladı</Text>
              </Pressable>
            )}
            <Pressable onPress={() => setListe(!liste)}>
              <Text style={st.bag}>{liste ? 'Listeyi gizle' : capa ? 'Kaydıysa: o an söylenen satıra dokun' : 'Ya da o an söylenen satıra dokun'}</Text>
            </Pressable>
            {liste ? (
              <ScrollView style={st.liste} nestedScrollEnabled>
                {satirlar.map((s, k) => (
                  <Pressable key={k} onPress={() => { setCapa({ gercek: Date.now(), sarkiT: s.t }); setListe(false); }}
                    style={[st.listeSatir, k === i && { backgroundColor: 'rgba(168,85,247,0.35)' }]}>
                    <Text style={st.listeYazi}>{s.metin || '♪'}</Text>
                  </Pressable>
                ))}
              </ScrollView>
            ) : null}
          </>
        )}
    </View>
  );
}

const st = StyleSheet.create({
  icerik: { padding: 16, paddingBottom: 40, width: '100%', maxWidth: 560, alignSelf: 'center', gap: 12 },
  ustSatir: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  baslik: { color: '#fff', fontSize: 26, fontWeight: '900', letterSpacing: -0.5 },
  rozet: { color: '#ff6a88', backgroundColor: 'rgba(255,106,136,0.15)', fontSize: 9.5, fontWeight: '800', letterSpacing: 1, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 99, overflow: 'hidden' },
  aciklama: { color: R.soluk, fontSize: 13, lineHeight: 18, marginTop: 4 },
  kapat: { width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.12)', alignItems: 'center', justifyContent: 'center' },
  baslatKart: { alignItems: 'center', gap: 12, padding: 20, borderRadius: 26, backgroundColor: '#0b0816', borderWidth: 1, borderColor: R.kartCizgi },
  ikonBuyuk: { width: 86, height: 86, borderRadius: 43, backgroundColor: 'rgba(162,107,250,0.35)', borderWidth: 2, borderColor: R.mor, alignItems: 'center', justifyContent: 'center' },
  baslatBaslik: { color: '#fff', fontSize: 19, fontWeight: '800' },
  baslatYazi: { color: 'rgba(244,242,255,0.8)', fontSize: 14, lineHeight: 20, textAlign: 'center' },
  gizlilik: { flexDirection: 'row', gap: 8, alignItems: 'center', backgroundColor: 'rgba(126,232,250,0.08)', borderRadius: 12, padding: 10 },
  gizlilikYazi: { color: R.turkuaz, fontSize: 12.5, flex: 1, lineHeight: 17 },
  uyari: { color: '#ffd166', fontSize: 13, textAlign: 'center', lineHeight: 18 },
  buyukBtn: { flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', padding: 15 },
  buyukBtnYazi: { color: '#fff', fontWeight: '800', fontSize: 15.5 },
  kart: { borderRadius: 26, overflow: 'hidden', backgroundColor: '#0b0816', padding: 16 },
  kartUst: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  mikIkon: { width: 48, height: 48, borderRadius: 15, backgroundColor: '#111', borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  kartAd: { color: '#fff', fontSize: 18, fontWeight: '800' },
  kartAlt: { color: 'rgba(255,255,255,0.65)', fontSize: 12.5, marginTop: 1 },
  canli: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: 'rgba(255,106,136,0.15)', borderRadius: 99, paddingHorizontal: 9, paddingVertical: 4 },
  canliNokta: { width: 7, height: 7, borderRadius: 4, backgroundColor: '#ff6a88' },
  canliYazi: { color: '#ff6a88', fontSize: 10, fontWeight: '800', letterSpacing: 1 },
  bantlar: { flexDirection: 'row', marginTop: 16, paddingVertical: 12, paddingHorizontal: 8, backgroundColor: 'rgba(10,8,20,0.65)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)', borderRadius: 18 },
  ayrac: { width: 1, backgroundColor: 'rgba(255,255,255,0.12)' },
  altyazilar: { minHeight: 74, alignItems: 'center', justifyContent: 'center', gap: 4 },
  altyazi: { color: '#fff', fontSize: 18, fontWeight: '800', textAlign: 'center', textShadowColor: 'rgba(0,0,0,0.9)', textShadowRadius: 12 },
  altyaziEski: { fontSize: 13, fontWeight: '600', opacity: 0.5 },
  altyaziBos: { color: 'rgba(255,255,255,0.45)', fontSize: 13 },
  sozBtn: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 12, padding: 12, borderRadius: 16, backgroundColor: 'rgba(10,8,20,0.7)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)' },
  sozBtnAd: { color: '#fff', fontWeight: '700', fontSize: 14 },
  sozBtnAlt: { color: R.soluk, fontSize: 12, marginTop: 1 },
  sozKutu: { marginTop: 12, padding: 12, borderRadius: 16, gap: 10, backgroundColor: 'rgba(10,8,20,0.7)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)' },
  kapak: { width: 38, height: 38, borderRadius: 8, backgroundColor: '#222' },
  simdiki: { color: '#fff', fontSize: 22, fontWeight: '900', textAlign: 'center' },
  sonraki: { color: 'rgba(255,255,255,0.45)', fontSize: 14, textAlign: 'center' },
  duz: { color: R.yazi, fontSize: 14, lineHeight: 21 },
  basladiBtn: { flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', padding: 12, borderRadius: 14, backgroundColor: 'rgba(162,107,250,0.45)', borderWidth: 1, borderColor: R.mor },
  basladiYazi: { color: '#fff', fontWeight: '800', fontSize: 14.5 },
  bag: { color: R.turkuaz, fontSize: 12.5, fontWeight: '700', textAlign: 'center' },
  liste: { maxHeight: 220, backgroundColor: 'rgba(255,255,255,0.05)', borderRadius: 12, padding: 6 },
  listeSatir: { paddingHorizontal: 8, paddingVertical: 6, borderRadius: 6 },
  listeYazi: { color: 'rgba(244,242,255,0.85)', fontSize: 13.5 },
  ayarKart: { padding: 14, borderRadius: 20, backgroundColor: R.kart, borderWidth: 1, borderColor: R.kartCizgi },
  ayarSatir: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  cizgi: { borderTopWidth: 1, borderTopColor: R.kartCizgi, marginTop: 12, paddingTop: 12 },
  ayarAd: { color: R.yazi, fontWeight: '700', fontSize: 14.5, flex: 1 },
  ayarAlt: { color: R.soluk, fontSize: 12, marginTop: 2 },
  durdurBtn: { flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', padding: 14, borderRadius: 16, backgroundColor: 'rgba(255,94,87,0.25)', borderWidth: 1, borderColor: 'rgba(255,94,87,0.6)' },
  dipnot: { color: R.cokSoluk, fontSize: 11.5, lineHeight: 16 },
});
