// IsikModu.tsx: Tam ekran ışık modu
// Bütün ekran müziğin rengiyle (frekans) ve gücüyle (ses yüksekliği) parlar; bas davullarda
// beyaz bir çakma olur. İstenirse kamera flaşı da bas davullarda yanar.
// Karanlık bir odada, telefon masaya ya da duvara dönükken, göz ucuyla bile ritim takip edilebilir.
//
// GÜVENLİK: Işığa duyarlı epilepsi riskine karşı yanıp sönme saniyede en fazla 3 kez
// (WCAG "üç çakma" eşiği) ile sınırlandırıldı ve başlamadan önce uyarı gösterilir.

import React, { memo, useEffect, useRef, useState } from 'react';
import { Modal, Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { useOynatici } from '../durum';
import { Sarki } from '../veri';
import { R } from '../tema';
import { Guc, kickTitret } from '../titresim';
import { HissetKaydi, aktifAltyazi, altyaziMetni, egriDeger } from './kayit';
import { OlayIsaretcisi, ZamanTahmini } from './zaman';
import { hsl } from './Dinle';
import { aktifSatir, useSozler } from './sozler';

const EN_AZ_CAKMA_ARASI = 340;   // ms -> saniyede en fazla ~3 çakma

/** Görünmez kamera: sadece fener (flaş) kontrolü. Ayrı ve memo: her karede yeniden çizilmesin. */
const Fener = memo(function Fener({ acik }: { acik: boolean }) {
  return <CameraView style={st.kamera} facing="back" enableTorch={acik} active />;
});

type Props = { acik: boolean; kapat: () => void; sarki: Sarki; kayit: HissetKaydi; titresim: boolean; guc: Guc };

export function IsikModu(props: Props) {
  return (
    <Modal visible={props.acik} animationType="fade" onRequestClose={props.kapat} presentationStyle="fullScreen" statusBarTranslucent>
      {props.acik ? <Icerik {...props} /> : null}
    </Modal>
  );
}

function Icerik({ kapat, sarki, kayit, titresim, guc }: Props) {
  const ust = useSafeAreaInsets().top;
  const [basladi, setBasladi] = useState(false);
  const [flasAcik, setFlasAcik] = useState(false);
  const [izin, izinIste] = useCameraPermissions();
  const [fener, setFener] = useState(false);
  const [kare, setKare] = useState({ t: 0, cakma: 0 });
  const { oynatici, calanId, caliyor, cal, durdur } = useOynatici();
  const ayar = useRef({ titresim, guc, flasAcik });
  ayar.current = { titresim, guc, flasAcik };
  // ekran kararmasın (bazı cihaz/tarayıcılarda desteklenmeyebilir: hata uygulamayı durdurmasın)
  useEffect(() => {
    activateKeepAwakeAsync('isik').catch(() => {});
    return () => { Promise.resolve().then(() => deactivateKeepAwake('isik')).catch(() => {}); };
  }, []);
  const soz = useSozler(sarki, kayit);

  useEffect(() => {
    if (!basladi) return;
    let canli = true, sonCakma = 0, sonCizim = 0, cakma = 0;
    const zaman = new ZamanTahmini();
    const kickI = new OlayIsaretcisi(kayit.kick.map((o) => o.t));
    const dongu = () => {
      if (!canli) return;
      const { t, oynuyor, simdi } = zaman.oku(oynatici, calanId === sarki.id);
      const yeni = kickI.ilerle(t);
      if (oynuyor && yeni.length && simdi - sonCakma >= EN_AZ_CAKMA_ARASI) {
        sonCakma = simdi;
        cakma = 1;
        if (ayar.current.titresim) kickTitret(kayit.kick[yeni[yeni.length - 1]].g, ayar.current.guc);
        if (ayar.current.flasAcik) {
          setFener(true);
          setTimeout(() => canli && setFener(false), 90);
        }
      }
      cakma *= 0.86;
      if (simdi - sonCizim > 40) { sonCizim = simdi; setKare({ t, cakma }); }
      requestAnimationFrame(dongu);
    };
    requestAnimationFrame(dongu);
    return () => { canli = false; setFener(false); };
  }, [basladi, kayit, oynatici, calanId, sarki.id]);

  const baslat = async () => {
    setBasladi(true);
    if (!(calanId === sarki.id && caliyor)) await cal(sarki, true);
  };
  const flasDegistir = async (v: boolean) => {
    if (v && !izin?.granted) {
      const c = await izinIste();
      if (!c.granted) return;
    }
    setFlasAcik(v);
  };

  if (!basladi) {
    return (
      <View style={[st.uyariKap, { paddingTop: ust + 30 }]}>
        <Text style={st.uyariEmoji}>⚠️</Text>
        <Text style={st.uyariBaslik}>Işık modu yanıp sönen ışık içerir</Text>
        <Text style={st.uyariMetin}>Işığa duyarlı epilepsisi olanlar bu modu kullanmamalı. Güvenlik için yanıp sönme saniyede en fazla 3 kez ile sınırlandırıldı.</Text>
        <Text style={st.uyariMetin}>Telefonu masaya ya da duvara dönük koy, odayı karart. Ekranın rengi müziğin tınısını, parlaklığı ses yüksekliğini, beyaz çakmalar bas davulu gösterir.</Text>
        <View style={st.flasSatir}>
          <View style={{ flex: 1 }}>
            <Text style={st.flasAd}>🔦 Kamera flaşını da kullan</Text>
            <Text style={st.flasAlt}>Bas davullarda flaş yanar (kamera izni ister).</Text>
          </View>
          <Switch value={flasAcik} onValueChange={flasDegistir} trackColor={{ true: R.mor }} />
        </View>
        <Pressable onPress={baslat} style={st.baslat}><Text style={st.baslatYazi}>Anladım, başlat</Text></Pressable>
        <Pressable onPress={kapat} style={{ padding: 12 }}><Text style={st.vazgec}>Vazgeç</Text></Pressable>
      </View>
    );
  }

  const { t, cakma } = kare;
  const hue = egriDeger(kayit.renk, t) * 270;
  const ses = egriDeger(kayit.guc, t);
  const altyazi = aktifAltyazi(kayit, t);
  const satirlar = soz.durum === 'hazir' && soz.kesin ? soz.sozler.senkron : null;   // emin değilsek yanlış satır gösterme
  const si = satirlar ? aktifSatir(satirlar, soz.durum === 'hazir' ? soz.ofset : 0, t) : -1;

  return (
    <Pressable style={[st.tam, { backgroundColor: hsl(hue, 85, 8 + 42 * ses) }]} onPress={() => (caliyor ? durdur() : cal(sarki))}>
      {/* bas davul çakması */}
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: '#fff', opacity: cakma * 0.75 }]} />
      {/* flaş için görünmez kamera (sadece fener kontrolü) */}
      {flasAcik && izin?.granted ? <Fener acik={fener} /> : null}
      <View style={[st.ustBar, { top: ust + 10 }]}>
        <Text style={st.sarkiAd} numberOfLines={1}>{sarki.s} · {sarki.a}</Text>
        <Pressable onPress={kapat} hitSlop={12} style={st.kapat}><Text style={st.kapatYazi}>✕</Text></Pressable>
      </View>
      {satirlar && si >= 0 ? (
        <View pointerEvents="none" style={st.soz}>
          <Text style={st.sozYazi}>{satirlar[si].metin}</Text>
          {si + 1 < satirlar.length ? <Text style={st.sozSonraki}>{satirlar[si + 1].metin}</Text> : null}
        </View>
      ) : null}
      {altyazi ? (
        <View pointerEvents="none" style={st.altyazi}>
          {altyazi.olaylar.map((a, i) => { const m = altyaziMetni(a); return <Text key={i} style={st.altyaziYazi}>{m.emoji} {m.metin}</Text>; })}
        </View>
      ) : null}
      {!caliyor ? <Text style={st.dokun}>Devam etmek için ekrana dokun</Text> : null}
    </Pressable>
  );
}

const st = StyleSheet.create({
  tam: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  kamera: { position: 'absolute', width: 1, height: 1, opacity: 0, left: 0, top: 0 },
  ustBar: { position: 'absolute', left: 16, right: 16, flexDirection: 'row', alignItems: 'center', gap: 10 },
  sarkiAd: { flex: 1, color: 'rgba(255,255,255,0.8)', fontWeight: '700', fontSize: 14 },
  kapat: { width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(0,0,0,0.4)', alignItems: 'center', justifyContent: 'center' },
  kapatYazi: { color: '#fff', fontSize: 18, fontWeight: '900' },
  altyazi: { position: 'absolute', bottom: 60, left: 20, right: 20, backgroundColor: 'rgba(0,0,0,0.55)', borderRadius: 16, padding: 12 },
  altyaziYazi: { color: '#fff', fontSize: 20, fontWeight: '900', textAlign: 'center' },
  soz: { position: 'absolute', left: 20, right: 20, top: '35%', alignItems: 'center', gap: 10 },
  sozYazi: { color: '#fff', fontSize: 30, fontWeight: '900', textAlign: 'center', lineHeight: 38, textShadowColor: 'rgba(0,0,0,0.6)', textShadowRadius: 8 },
  sozSonraki: { color: 'rgba(255,255,255,0.65)', fontSize: 18, fontWeight: '700', textAlign: 'center', textShadowColor: 'rgba(0,0,0,0.6)', textShadowRadius: 6 },
  dokun: { color: '#fff', fontSize: 16, fontWeight: '800', opacity: 0.85 },
  uyariKap: { flex: 1, backgroundColor: R.arka1, paddingHorizontal: 24, alignItems: 'center', gap: 14 },
  uyariEmoji: { fontSize: 54 },
  uyariBaslik: { color: '#fff', fontSize: 22, fontWeight: '900', textAlign: 'center' },
  uyariMetin: { color: R.soluk, fontSize: 15, lineHeight: 22, textAlign: 'center' },
  flasSatir: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 16, backgroundColor: R.kart, borderWidth: 1, borderColor: R.kartCizgi, alignSelf: 'stretch', marginTop: 6 },
  flasAd: { color: '#fff', fontWeight: '800', fontSize: 15 },
  flasAlt: { color: R.soluk, fontSize: 12.5, marginTop: 2 },
  baslat: { backgroundColor: R.pembe, paddingVertical: 16, alignSelf: 'stretch', alignItems: 'center', borderRadius: 18, marginTop: 8 },
  baslatYazi: { color: '#fff', fontWeight: '900', fontSize: 17 },
  vazgec: { color: R.turkuaz, fontWeight: '700', fontSize: 15 },
});
