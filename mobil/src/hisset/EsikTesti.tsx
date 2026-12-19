// EsikTesti.tsx: Kişisel hissetme eşiği testi
// Güçlüden zayıfa doğru titreşimler gönderilir; kullanıcı "hissettim / hissetmedim" der.
// Hissedilen en zayıf seviye kaydedilir ve uygulamadaki tüm titreşimler bunun altına inmez.
// (Dokunma hassasiyeti kişiden kişiye, yaşa ve telefon tutuşuna göre çok değişir.)

import React, { useEffect, useRef, useState } from 'react';
import { Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as FileSystem from 'expo-file-system/legacy';
import { R } from '../tema';
import { ESIK_SEVIYELERI_MS, IOS_ESIK_SEVIYELERI, esikAyarla, esikDeneme, esikOku } from '../titresim';

const DOSYA = (FileSystem.documentDirectory ?? '') + 'kisisel_esik.json';
const ios = Platform.OS === 'ios';
const SEVIYELER = ios ? IOS_ESIK_SEVIYELERI : ESIK_SEVIYELERI_MS;
const IOS_ADLAR: Record<number, string> = { 4: 'Güçlü', 2: 'Orta', 1: 'Hafif', 0: 'Çok yumuşak' };
export const esikYazisi = (e: { ms: number; ios: number }) =>
  ios ? (e.ios ? `en az "${IOS_ADLAR[e.ios] ?? e.ios}"` : 'ayarlanmadı') : (e.ms ? `en az ${e.ms} ms` : 'ayarlanmadı');

/** Uygulama açılınca kayıtlı eşiği yükler */
export async function esikYukle() {
  if (Platform.OS === 'web' || !FileSystem.documentDirectory) return esikOku();
  try {
    esikAyarla(JSON.parse(await FileSystem.readAsStringAsync(DOSYA)));
  } catch {}
  return esikOku();
}
async function esikKaydet(e: { ms: number; ios: number }) {
  esikAyarla(e);
  if (Platform.OS === 'web' || !FileSystem.documentDirectory) return;
  try { await FileSystem.writeAsStringAsync(DOSYA, JSON.stringify(e)); } catch {}
}

type Asama = 'giris' | 'test' | 'sonuc';

export function EsikTesti({ acik, kapat, bitti }: { acik: boolean; kapat: () => void; bitti: (e: { ms: number; ios: number }) => void }) {
  const ust = useSafeAreaInsets().top;
  const [asama, setAsama] = useState<Asama>('giris');
  const [adim, setAdim] = useState(0);
  const [gonderiliyor, setGonderiliyor] = useState(false);
  const [sonuc, setSonuc] = useState<number | null>(null);   // hissedilen en zayıf seviye (yoksa null)
  const zaman = useRef<ReturnType<typeof setTimeout>[]>([]);

  const temizle = () => { zaman.current.forEach(clearTimeout); zaman.current = []; };
  useEffect(() => { if (acik) { setAsama('giris'); setAdim(0); setSonuc(null); } return temizle; }, [acik]);

  // Her adımda titreşimi iki kez gönder (kaçırılmasın)
  const gonder = (i: number) => {
    temizle();
    setGonderiliyor(true);
    zaman.current.push(setTimeout(() => esikDeneme(SEVIYELER[i]), 500));
    zaman.current.push(setTimeout(() => esikDeneme(SEVIYELER[i]), 1300));
    zaman.current.push(setTimeout(() => setGonderiliyor(false), 1700));
  };
  useEffect(() => { if (asama === 'test') gonder(adim); }, [asama, adim]); // eslint-disable-line react-hooks/exhaustive-deps

  const cevap = (hissetti: boolean) => {
    if (hissetti) {
      if (adim + 1 < SEVIYELER.length) setAdim(adim + 1);
      else { setSonuc(SEVIYELER[adim]); setAsama('sonuc'); }
    } else {
      setSonuc(adim > 0 ? SEVIYELER[adim - 1] : null);
      setAsama('sonuc');
    }
  };

  const kaydet = async () => {
    if (sonuc === null) { kapat(); return; }
    const e = ios ? { ms: 0, ios: sonuc } : { ms: sonuc, ios: 0 };
    await esikKaydet(e);
    bitti(e);
    kapat();
  };

  const ilerleme = (adim + (asama === 'sonuc' ? 1 : 0)) / SEVIYELER.length;

  return (
    <Modal visible={acik} animationType="slide" onRequestClose={kapat} presentationStyle="fullScreen">
      <View style={[st.kap, { paddingTop: ust + 16 }]}>
        <View style={st.ustSatir}>
          <Text style={st.baslik}>🎯 Kişisel eşik testi</Text>
          <Pressable onPress={kapat} hitSlop={10}><Text style={st.kapat}>Kapat</Text></Pressable>
        </View>
        <View style={st.cubuk}><View style={[st.cubukDolu, { width: `${ilerleme * 100}%` }]} /></View>

        {asama === 'giris' ? (
          <View style={st.govde}>
            <Text style={st.buyuk}>Hissedebildiğin en hafif titreşimi bulalım</Text>
            <Text style={st.metin}>Telefonu, müzik dinlerken tutacağın gibi tut: avucunda ya da göğsüne yaslı. Güçlüden hafife doğru titreşimler gelecek; her birinde hissedip hissetmediğini söyle.</Text>
            <Text style={st.metin}>Sonuç kaydedilir; uygulamadaki hiçbir titreşim artık senin hissedemeyeceğin kadar zayıf olmaz.</Text>
            <Pressable onPress={() => setAsama('test')} style={st.anaBtn}><Text style={st.anaBtnYazi}>Teste başla</Text></Pressable>
          </View>
        ) : asama === 'test' ? (
          <View style={st.govde}>
            <Text style={st.adim}>{adim + 1} / {SEVIYELER.length}</Text>
            <View style={[st.daire, gonderiliyor && { borderColor: R.turkuaz, backgroundColor: 'rgba(126,232,250,0.12)' }]}>
              <Text style={st.daireYazi}>{gonderiliyor ? '📳' : '❓'}</Text>
            </View>
            <Text style={st.buyuk}>{gonderiliyor ? 'Titreşim gönderiliyor…' : 'Bir titreşim hissettin mi?'}</Text>
            <Text style={st.metin}>{ios ? `Seviye: ${IOS_ADLAR[SEVIYELER[adim]]}` : `Süre: ${SEVIYELER[adim]} ms`} (iki kez gönderildi)</Text>
            <View style={st.butonlar}>
              <Pressable disabled={gonderiliyor} onPress={() => cevap(true)} style={[st.cevap, { backgroundColor: '#06d6a0' }, gonderiliyor && { opacity: 0.4 }]}>
                <Text style={st.cevapYazi}>✅ Hissettim</Text>
              </Pressable>
              <Pressable disabled={gonderiliyor} onPress={() => cevap(false)} style={[st.cevap, { backgroundColor: '#ff5e57' }, gonderiliyor && { opacity: 0.4 }]}>
                <Text style={st.cevapYazi}>❌ Hissetmedim</Text>
              </Pressable>
            </View>
            <Pressable disabled={gonderiliyor} onPress={() => gonder(adim)} style={st.tekrar}><Text style={st.tekrarYazi}>🔁 Tekrar gönder</Text></Pressable>
          </View>
        ) : (
          <View style={st.govde}>
            {sonuc === null ? (
              <>
                <Text style={st.daireYazi}>⚠️</Text>
                <Text style={st.buyuk}>En güçlü titreşimi bile hissetmedin</Text>
                <Text style={st.metin}>Telefonun titreşimi kapalı olabilir. Sessiz / rahatsız etme modunu kapat; Ayarlar → Ses ve titreşim bölümünde titreşimi aç; güç tasarrufunu kapat. Sonra testi tekrarla.</Text>
              </>
            ) : (
              <>
                <Text style={st.daireYazi}>✅</Text>
                <Text style={st.buyuk}>Hissettiğin en hafif titreşim: {ios ? IOS_ADLAR[sonuc] : `${sonuc} ms`}</Text>
                <Text style={st.metin}>Uygulamadaki bütün titreşimler (bas davul, zil, bas hattı, dokunarak hisset) artık en az bu güçte olacak. İstediğin zaman testi tekrarlayabilirsin.</Text>
              </>
            )}
            <Pressable onPress={kaydet} style={st.anaBtn}><Text style={st.anaBtnYazi}>{sonuc === null ? 'Tamam' : 'Kaydet'}</Text></Pressable>
            <Pressable onPress={() => { setAdim(0); setSonuc(null); setAsama('test'); }} style={st.tekrar}><Text style={st.tekrarYazi}>Testi tekrarla</Text></Pressable>
          </View>
        )}
      </View>
    </Modal>
  );
}

const st = StyleSheet.create({
  kap: { flex: 1, backgroundColor: R.arka1, paddingHorizontal: 22 },
  ustSatir: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  baslik: { color: '#fff', fontSize: 22, fontWeight: '900' },
  kapat: { color: R.turkuaz, fontSize: 15, fontWeight: '700' },
  cubuk: { height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.1)', marginTop: 16, overflow: 'hidden' },
  cubukDolu: { height: 6, backgroundColor: R.turkuaz },
  govde: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 16, paddingBottom: 60 },
  buyuk: { color: '#fff', fontSize: 22, fontWeight: '900', textAlign: 'center' },
  metin: { color: R.soluk, fontSize: 15, lineHeight: 22, textAlign: 'center' },
  adim: { color: R.cokSoluk, fontSize: 14, fontWeight: '700' },
  daire: { width: 150, height: 150, borderRadius: 75, borderWidth: 4, borderColor: R.kartCizgi, alignItems: 'center', justifyContent: 'center' },
  daireYazi: { fontSize: 56 },
  butonlar: { flexDirection: 'row', gap: 12, marginTop: 8 },
  cevap: { flex: 1, paddingVertical: 18, borderRadius: 18, alignItems: 'center' },
  cevapYazi: { color: '#fff', fontSize: 17, fontWeight: '900' },
  tekrar: { paddingVertical: 10, paddingHorizontal: 16 },
  tekrarYazi: { color: R.turkuaz, fontWeight: '700', fontSize: 14.5 },
  anaBtn: { backgroundColor: R.mor, paddingVertical: 16, paddingHorizontal: 40, borderRadius: 18, marginTop: 10 },
  anaBtnYazi: { color: '#fff', fontWeight: '900', fontSize: 17 },
});
