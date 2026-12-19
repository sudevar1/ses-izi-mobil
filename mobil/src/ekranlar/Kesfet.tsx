// Kesfet.tsx: şarkı seç, dinle, ses olarak en benzer şarkıları gör

import React, { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { Keyboard, Linking, Modal, Platform, Pressable, ScrollView, ScrollViewInstance, StyleSheet, Switch, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useSecim } from '../durum';
import { ara, oneriBul, istatistik, Sarki } from '../veri';
import { R, DEGRADE, katRenk } from '../tema';
import { Baslik, HataSeridi, Kart, OynatButonu, Rozet } from '../bilesenler/ortak';
import { Radar } from '../bilesenler/Radar';
import { SarkiSecici, SonucSatiri } from '../bilesenler/SarkiSecici';
import { Sozler, sozleriGetir } from '../hisset/sozler';

export function Kesfet(_: { aktif?: boolean }) {
  const { width } = useWindowDimensions();
  const genislik = Math.min(width, 560) - 32;
  const { secili, sec, ayarlar } = useSecim();
  const [aramaAcik, setAramaAcik] = useState(false);
  const [sorgu, setSorgu] = useState('');
  const ertelenmisSorgu = useDeferredValue(sorgu);
  const sonuclar = useMemo(() => (ertelenmisSorgu.trim() ? ara(ertelenmisSorgu) : []), [ertelenmisSorgu]);
  const [ayarAcik, setAyarAcik] = useState(false);
  const kaydir = useRef<ScrollViewInstance>(null);

  const oneriler = useMemo(
    () => oneriBul(secili, ayarlar.oneriSayisi, ayarlar),
    [secili, ayarlar],
  );
  const ilk = oneriler[0]?.sarki;

  const sec2 = (s: Sarki) => {
    sec(s);
    setSorgu('');
    Keyboard.dismiss();
    kaydir.current?.scrollTo({ y: 0, animated: true });
  };

  return (
    <ScrollView ref={kaydir} contentContainerStyle={st.icerik} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
      {/* Üst başlık */}
      <View style={st.ust}>
        <View style={{ flex: 1 }}>
          <Text style={st.ekranBaslik}>🎧 Keşfet</Text>
          <Text style={st.slogan}>{istatistik.ozet.sarki} şarkı · {istatistik.ozet.sanatci} sanatçı · {istatistik.ozet.kume} ses kümesi</Text>
        </View>
        <Pressable onPress={() => setAyarAcik(true)} style={st.ayarBtn} hitSlop={8}>
          <Ionicons name="options-outline" size={20} color="#fff" />
        </Pressable>
      </View>

      {istatistik.ozet.demo ? (
        <View style={st.demo}>
          <Ionicons name="flask-outline" size={16} color="#ffd166" />
          <Text style={st.demoYazi}>DEMO verisi (sentetik seslerle). Gerçek sonuçlar için bilgisayarda 5_mobil_veri.py'yi çalıştır.</Text>
        </View>
      ) : null}

      {/* Arama: her harfte şarkı adı ve sanatçıya göre canlı sonuç */}
      <View style={[st.arama, sorgu ? { borderColor: R.mor } : null]}>
        <Ionicons name="search" size={18} color={sorgu ? R.turkuaz : R.soluk} />
        <TextInput value={sorgu} onChangeText={setSorgu} placeholder="Şarkı veya sanatçı ara…"
          placeholderTextColor={R.cokSoluk} style={st.aramaGirdi} autoCorrect={false} autoCapitalize="none"
          spellCheck={false} returnKeyType="search" onSubmitEditing={() => Keyboard.dismiss()} />
        {sorgu ? <Ionicons name="close-circle" size={19} color={R.soluk} onPress={() => setSorgu('')} />
          : <Pressable onPress={() => setAramaAcik(true)} hitSlop={8}><Ionicons name="list" size={20} color={R.soluk} /></Pressable>}
      </View>
      {sorgu.trim() ? (
        <View style={st.sonucKutu}>
          {sonuclar.length === 0 ? (
            <Text style={st.sonucYok}>"{sorgu}" için sonuç yok</Text>
          ) : (
            <>
              {sonuclar.slice(0, 8).map((s) => <SonucSatiri key={s.id} sarki={s} sorgu={ertelenmisSorgu} onPress={sec2} />)}
              {sonuclar.length > 8 ? (
                <Pressable onPress={() => setAramaAcik(true)} style={st.tumu}>
                  <Text style={st.tumuYazi}>Tüm {sonuclar.length} sonucu gör</Text>
                  <Ionicons name="chevron-forward" size={16} color={R.turkuaz} />
                </Pressable>
              ) : null}
            </>
          )}
        </View>
      ) : null}

      {/* Seçili şarkı */}
      <View style={[st.hero, { height: genislik * 0.92 }]}>
        <Image source={secili.kp} style={StyleSheet.absoluteFill} contentFit="cover" transition={250} />
        <LinearGradient colors={['rgba(15,12,41,0)', 'rgba(15,12,41,0.55)', 'rgba(15,12,41,0.97)']}
          locations={[0.3, 0.6, 1]} style={StyleSheet.absoluteFill} />
        <View style={st.heroAlt}>
          <Rozet kategori={secili.k} />
          <Text style={st.heroAd} numberOfLines={2}>{secili.s}</Text>
          <Text style={st.heroSanatci} numberOfLines={1}>{secili.a}{secili.al ? `  ·  ${secili.al}` : ''}</Text>
          <View style={st.heroButonlar}>
            <OynatButonu sarki={secili} boyut={58} degrade />
            <Pressable onPress={() => Linking.openURL(`https://www.deezer.com/track/${secili.id}`)} style={st.deezer}>
              <Text style={st.deezerYazi}>Deezer'da dinle</Text>
              <Ionicons name="open-outline" size={15} color="#fff" />
            </Pressable>
          </View>
        </View>
      </View>
      <HataSeridi />

      {/* Metrikler */}
      <View style={st.metrikler}>
        <Metrik ikon="speedometer-outline" ad="Tempo" deger={`${Math.round(secili.f.tempo)}`} birim="BPM" />
        <Metrik ikon="sunny-outline" ad="Parlaklık" deger={`${Math.round(secili.f.parlaklik)}`} birim="Hz" />
        <Metrik ikon="pulse-outline" ad="Bas oranı" deger={`%${Math.round(secili.f.bas_orani * 100)}`} />
        <Metrik ikon="musical-note-outline" ad="Baskın nota" deger={secili.n} />
      </View>

      {/* Radar */}
      <Baslik alt="Özellikler tüm şarkılar içindeki yüzdelik sıraya çevrildi (0-100).">Ses parmak izi</Baslik>
      <Kart style={{ paddingVertical: 4 }}>
        <Radar boyut={genislik - 28} seriler={[
          { ad: secili.s, degerler: secili.p, renk: R.pembe },
          ...(ilk ? [{ ad: ilk.s, degerler: ilk.p, renk: R.mavi }] : []),
        ]} />
        <View style={{ height: 10 }} />
      </Kart>

      {/* Şarkı sözleri (web'deki gibi: LRCLIB'den canlı çekilir, kaydedilmez) */}
      <Baslik alt="LRCLIB'den canlı çekilir, telefona kaydedilmez. Zamanlı sözler 🌈 Hisset sekmesinde şarkıyla birlikte akar.">📝 Şarkı sözleri</Baslik>
      <SozKutusu sarki={secili} />

      {/* Öneriler */}
      <Baslik alt={`33 ses özelliğinin kosinüs benzerliği${ayarlar.ayniTur ? ' · sadece aynı tür' : ''}${ayarlar.farkliSanatci ? ' · farklı sanatçılar' : ''}`}>
        💜 Bunu sevdiysen bunları da dinle
      </Baslik>
      {oneriler.length === 0 ? (
        <Kart><Text style={{ color: R.soluk }}>Bu filtrelerle öneri bulunamadı.</Text></Kart>
      ) : (
        <View style={st.izgara}>
          {oneriler.map((o) => (
            <Pressable key={o.sarki.id} onPress={() => sec2(o.sarki)}
              style={({ pressed }) => [st.oneriKart, pressed && { backgroundColor: 'rgba(255,255,255,0.1)' }]}>
              <View style={{ alignSelf: 'stretch' }}>
                <Image source={o.sarki.kp} style={st.oneriKapak} transition={200} />
                <View style={st.kartOynat}><OynatButonu sarki={o.sarki} boyut={36} /></View>
              </View>
              <Text style={st.oneriAd} numberOfLines={1}>{o.sarki.s}</Text>
              <Text style={st.oneriSanatci} numberOfLines={1}>{o.sarki.a}</Text>
              <View style={{ alignSelf: 'center' }}><Rozet kategori={o.sarki.k} kucuk /></View>
              <Text style={st.yuzde}>%{o.yuzde} benzer</Text>
            </Pressable>
          ))}
        </View>
      )}
      <Text style={st.dipnot}>Bir öneriye dokunursan o şarkı seçilir ve ona benzeyenler gelir. Benzerlik: -1..1 aralığı %0..%100'e çevrildi.</Text>

      <SarkiSecici acik={aramaAcik} kapat={() => setAramaAcik(false)} secildi={sec2} ilkSorgu={sorgu} />
      <AyarPenceresi acik={ayarAcik} kapat={() => setAyarAcik(false)} />
    </ScrollView>
  );
}

function SozKutusu({ sarki }: { sarki: Sarki }) {
  const [d, setD] = useState<{ id: number; s: Sozler | null; hata?: boolean } | null>(null);
  useEffect(() => {
    let canli = true;
    setD(null);
    sozleriGetir(sarki)
      .then((x) => canli && setD({ id: sarki.id, s: x }))
      .catch(() => canli && setD({ id: sarki.id, s: null, hata: true }));
    return () => { canli = false; };
  }, [sarki.id]);
  const metin = d?.s ? (d.s.duz || d.s.senkron?.map((x) => x.metin).join('\n') || '').replace(/\[\d+:\d+(?:\.\d+)?\]\s*/g, '') : '';
  return (
    <Kart>
      {!d || d.id !== sarki.id ? <Text style={st.sozBilgi}>Sözler getiriliyor…</Text>
        : d.hata ? <Text style={st.sozBilgi}>Söz servisine bağlanılamadı (internet bağlantısını kontrol et).</Text>
        : !metin ? <Text style={st.sozBilgi}>Bu şarkının sözü bulunamadı (enstrümantal olabilir).</Text>
        : (
          <ScrollView style={{ maxHeight: 360 }} nestedScrollEnabled showsVerticalScrollIndicator>
            <Text style={st.sozMetin} selectable>{metin}</Text>
          </ScrollView>
        )}
    </Kart>
  );
}

function Metrik({ ikon, ad, deger, birim }: { ikon: any; ad: string; deger: string; birim?: string }) {
  return (
    <View style={st.metrik}>
      <Ionicons name={ikon} size={18} color={R.turkuaz} />
      <Text style={st.metrikDeger}>{deger}{birim ? <Text style={st.metrikBirim}> {birim}</Text> : null}</Text>
      <Text style={st.metrikAd}>{ad}</Text>
    </View>
  );
}

function AyarPenceresi({ acik, kapat }: { acik: boolean; kapat: () => void }) {
  const { ayarlar, ayarla } = useSecim();
  return (
    <Modal visible={acik} transparent animationType="fade" onRequestClose={kapat}>
      <Pressable style={st.perde} onPress={kapat}>
        <Pressable style={st.ayarKart} onPress={() => {}}>
          <Text style={[st.logo, { fontSize: 20, marginBottom: 14 }]}>Öneri ayarları</Text>

          <Text style={st.ayarEtiket}>Kaç öneri gösterilsin?</Text>
          <View style={st.sayac}>
            <Pressable style={st.sayacBtn} onPress={() => ayarla({ oneriSayisi: Math.max(3, ayarlar.oneriSayisi - 1) })}>
              <Ionicons name="remove" size={20} color="#fff" />
            </Pressable>
            <Text style={st.sayacDeger}>{ayarlar.oneriSayisi}</Text>
            <Pressable style={st.sayacBtn} onPress={() => ayarla({ oneriSayisi: Math.min(15, ayarlar.oneriSayisi + 1) })}>
              <Ionicons name="add" size={20} color="#fff" />
            </Pressable>
          </View>

          <View style={st.anahtarSatir}>
            <Text style={st.ayarEtiket}>Sadece aynı kategoriden öner</Text>
            <Switch value={ayarlar.ayniTur} onValueChange={(v) => ayarla({ ayniTur: v })} trackColor={{ true: R.mor }} />
          </View>
          <View style={st.anahtarSatir}>
            <Text style={st.ayarEtiket}>Aynı sanatçıyı önerme</Text>
            <Switch value={ayarlar.farkliSanatci} onValueChange={(v) => ayarla({ farkliSanatci: v })} trackColor={{ true: R.mor }} />
          </View>

          <Pressable onPress={kapat} style={{ marginTop: 18, borderRadius: 14, overflow: 'hidden' }}>
            <LinearGradient colors={DEGRADE} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ padding: 13, alignItems: 'center' }}>
              <Text style={{ color: '#fff', fontWeight: '800', fontSize: 15 }}>Tamam</Text>
            </LinearGradient>
          </Pressable>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const st = StyleSheet.create({
  icerik: { padding: 16, paddingBottom: 40, width: '100%', maxWidth: 560, alignSelf: 'center' },
  ust: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 },
  logo: { color: '#fff', fontSize: 30, fontWeight: '900', letterSpacing: -0.8 },
  slogan: { color: R.soluk, fontSize: 12.5, marginTop: 2 },
  ayarBtn: { width: 42, height: 42, borderRadius: 21, backgroundColor: 'rgba(255,255,255,0.1)', alignItems: 'center', justifyContent: 'center' },
  arama: { flexDirection: 'row', alignItems: 'center', gap: 10, height: 46, borderRadius: 15, paddingHorizontal: 14, backgroundColor: 'rgba(255,255,255,0.08)', borderWidth: 1, borderColor: R.kartCizgi, marginBottom: 14 },
  aramaGirdi: { flex: 1, color: R.yazi, fontSize: 15.5, height: '100%', ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as any) : null) },
  sonucKutu: { backgroundColor: R.arka2, borderRadius: 18, borderWidth: 1, borderColor: R.kartCizgi, padding: 6, marginTop: -6, marginBottom: 14 },
  sonucYok: { color: R.soluk, padding: 14, textAlign: 'center' },
  tumu: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 4, padding: 12, borderTopWidth: 1, borderTopColor: R.kartCizgi, marginTop: 4 },
  tumuYazi: { color: R.turkuaz, fontWeight: '700', fontSize: 14 },
  hero: { borderRadius: 26, overflow: 'hidden', backgroundColor: '#1a1636', justifyContent: 'flex-end' },
  heroAlt: { padding: 18, gap: 6 },
  heroAd: { color: '#fff', fontSize: 28, fontWeight: '900', letterSpacing: -0.6, marginTop: 4 },
  heroSanatci: { color: 'rgba(255,255,255,0.8)', fontSize: 14.5 },
  heroButonlar: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 10 },
  deezer: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 16, height: 42, borderRadius: 21, backgroundColor: 'rgba(255,255,255,0.14)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.2)' },
  deezerYazi: { color: '#fff', fontWeight: '700', fontSize: 13.5 },
  metrikler: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 14 },
  metrik: { flexGrow: 1, flexBasis: '45%', backgroundColor: R.kart, borderColor: R.kartCizgi, borderWidth: 1, borderRadius: 18, padding: 13, gap: 4 },
  metrikDeger: { color: '#fff', fontSize: 22, fontWeight: '800', marginTop: 4 },
  metrikBirim: { color: R.soluk, fontSize: 13, fontWeight: '600' },
  metrikAd: { color: R.soluk, fontSize: 12.5 },
  ekranBaslik: { color: '#fff', fontSize: 28, fontWeight: '900', letterSpacing: -0.6 },
  sozBilgi: { color: R.soluk, fontSize: 13.5 },
  sozMetin: { color: R.yazi, fontSize: 14.5, lineHeight: 22 },
  izgara: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 10 },
  oneriKart: { width: '48.5%', alignItems: 'center', gap: 4, padding: 10, borderRadius: 16, backgroundColor: R.kart, borderWidth: 1, borderColor: R.kartCizgi },
  kartOynat: { position: 'absolute', right: 6, bottom: 6 },
  oneri: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 10, borderRadius: 18, backgroundColor: R.kart, borderWidth: 1, borderColor: R.kartCizgi, overflow: 'hidden' },
  oneriKapak: { width: '100%', aspectRatio: 1, borderRadius: 12, backgroundColor: '#222', marginBottom: 4 },
  sira: { position: 'absolute', top: -4, left: -4, width: 22, height: 22, borderRadius: 11, backgroundColor: R.arka1, borderWidth: 1, borderColor: R.kartCizgi, alignItems: 'center', justifyContent: 'center' },
  siraYazi: { color: '#fff', fontSize: 11, fontWeight: '800' },
  oneriAd: { color: '#fff', fontSize: 14.5, fontWeight: '700', textAlign: 'center', alignSelf: 'stretch' },
  oneriSanatci: { color: R.soluk, fontSize: 12.5, textAlign: 'center', alignSelf: 'stretch' },
  yuzde: { color: R.turkuaz, fontSize: 18, fontWeight: '900', marginTop: 2 },
  benzerlikCubugu: { position: 'absolute', left: 0, bottom: 0, height: 3, opacity: 0.8 },
  demo: { flexDirection: 'row', gap: 8, alignItems: 'center', backgroundColor: 'rgba(255,209,102,0.1)', borderColor: 'rgba(255,209,102,0.35)', borderWidth: 1, borderRadius: 14, padding: 10, marginBottom: 12 },
  demoYazi: { color: '#ffe8b0', fontSize: 12, flex: 1, lineHeight: 16 },
  dipnot: { color: R.cokSoluk, fontSize: 11.5, marginTop: 12, lineHeight: 16 },
  perde: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center', padding: 24 },
  ayarKart: { backgroundColor: R.arka2, borderRadius: 24, padding: 20, borderWidth: 1, borderColor: R.kartCizgi, width: '100%', maxWidth: 420, alignSelf: 'center' },
  ayarEtiket: { color: R.yazi, fontSize: 14.5, flex: 1 },
  sayac: { flexDirection: 'row', alignItems: 'center', gap: 18, marginTop: 10, marginBottom: 8 },
  sayacBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.12)', alignItems: 'center', justifyContent: 'center' },
  sayacDeger: { color: '#fff', fontSize: 24, fontWeight: '800', minWidth: 32, textAlign: 'center' },
  anahtarSatir: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 10, borderTopWidth: 1, borderTopColor: R.kartCizgi, marginTop: 6 },
});
