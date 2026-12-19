// Hisset.tsx: işitme engelliler için müziği görerek, dokunarak ve hissederek deneyimleme.
// Üstte renkli mod kartları (ModSecici):
//   🌈 Gör      : web'deki görsel müzik kartı (bas/vokal/tiz dalgaları, ruh hali, sözler)
//   📳 Titreşim : katmanlı titreşim dili + görsel sahne + canlı müzik altyazısı + yaklaşan vuruşlar
//   ✋ Dokun    : şarkının ses haritasını parmakla "okuma"
//   🎯 Ritim    : ritim oyunu ve titreşimin faydasını ölçen küçük deney aracı
//   🎤 Ortam    : çevrede çalan müziği mikrofonla canlı hissetme (tam ekran)
//   💡 Işık     : tam ekran ışık modu
//
// Dayandığı çalışmalar (rapor için):
//   - Nanayakkara vd. (CHI 2009) Haptic Chair: titreşim + müzik özelliklerini gösteren görsel ekran
//   - Karam, Russo, Fels (2008-2009) Model Human Cochlea: sesi frekans bantlarına ayırıp ayrı kanallarda hissettirme
//   - Not Impossible Labs (2018): her enstrümanı ayrı titreşimle hissettiren giyilebilir sistem
//   - Schmitz, Holloway, Cho (UCL): titreşimle duygu algısı; renk ekleme, kişiselleştirme, desenleri öğreten rehber

import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Switch, Text, View, useWindowDimensions } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSecim } from '../durum';
import { R } from '../tema';
import { Cip, HataSeridi } from '../bilesenler/ortak';
import { SeciliCubuk } from '../bilesenler/SeciliCubuk';
import { GUCLER, Guc, RehberParca, rehberParca } from '../titresim';
import { DUYGULAR, NOTA_ADLARI, useHissetKaydi } from '../hisset/kayit';
import { Dinle, Katmanlar } from '../hisset/Dinle';
import { Dokun } from '../hisset/Dokun';
import { Ritim } from '../hisset/Ritim';
import { SERIT_RENK } from '../hisset/Seritler';
import { EsikTesti, esikYazisi, esikYukle } from '../hisset/EsikTesti';
import { IsikModu } from '../hisset/IsikModu';
import { esikOku } from '../titresim';
import { OrtamModu } from '../ortam/OrtamModu';
import { GorselKart } from './HissetKart';
import { MODLAR as MOD_KARTLARI, ModAnahtar, ModSecici } from '../bilesenler/ModSecici';

const REHBER: { parca: RehberParca; emoji: string; ad: string; his: string; renk: string }[] = [
  { parca: 'kick', emoji: '🥁', ad: 'Bas davul', his: 'GÜM … GÜM', renk: SERIT_RENK.kick },
  { parca: 'tiz', emoji: '👏', ad: 'Trampet / zil', his: 'tık tık tık', renk: SERIT_RENK.tiz },
  { parca: 'bas', emoji: '🎸', ad: 'Bas hattı', his: 'vızzzzz', renk: SERIT_RENK.bas },
  { parca: 'hepsi', emoji: '🎵', ad: 'Hepsi birlikte', his: 'bir ritim gibi', renk: R.turkuaz },
];

export function Hisset({ aktif = true }: { aktif?: boolean }) {
  const { width } = useWindowDimensions();
  const G = Math.min(width, 560) - 32;
  const { secili } = useSecim();
  const [mod, setMod] = useState<ModAnahtar>('gor');
  const [kaydirma, setKaydirma] = useState(true);
  const [titresim, setTitresim] = useState(true);
  const [guc, setGuc] = useState<Guc>('orta');
  const [katmanlar, setKatmanlar] = useState<Katmanlar>({ kick: true, tiz: true, bas: true });
  const [rehberCalan, setRehberCalan] = useState<RehberParca | null>(null);
  const rehberDur = useRef<null | (() => void)>(null);

  const { durum, kayit, hata } = useHissetKaydi(secili, aktif);
  useEffect(() => () => rehberDur.current?.(), []);
  const [esik, setEsik] = useState(esikOku());
  const [esikAcik, setEsikAcik] = useState(false);
  const [isikAcik, setIsikAcik] = useState(false);
  const [ipucuAcik, setIpucuAcik] = useState(false);
  const [ortamAcik, setOrtamAcik] = useState(false);
  useEffect(() => { esikYukle().then(setEsik); }, []);
  // Işık modu ya da eşik testi açıkken arkadaki ekran durur (çift animasyon ve çift titreşim olmasın)
  const calisir = aktif && !isikAcik && !esikAcik && !ortamAcik;

  // Ortam ve Işık tam ekran açılır; seçili mod değişmez
  const modSec = (m: ModAnahtar) => {
    if (m === 'ortam') setOrtamAcik(true);
    else if (m === 'isik') { if (kayit) setIsikAcik(true); }
    else setMod(m);
  };

  const rehberCal = (p: RehberParca) => {
    rehberDur.current?.();
    setRehberCalan(p);
    rehberDur.current = rehberParca(p, guc, () => setRehberCalan(null));
  };

  return (
    <ScrollView contentContainerStyle={st.icerik} showsVerticalScrollIndicator={false} scrollEnabled={kaydirma}>
      <Text style={st.ekranBaslik}>🌈 Hisset</Text>
      <Text style={st.aciklama}>Müziği gör, dokun, titreşimle hisset. İşitme engelliler için tasarlandı. Bir mod seç:</Text>
      <ModSecici genislik={G} secili={mod} sec={modSec} />
      <Text style={st.modAciklama}>{MOD_ACIKLAMA[mod]}</Text>
      <OrtamModu acik={ortamAcik} kapat={() => setOrtamAcik(false)} />
      <SeciliCubuk oynat={false} />
      <HataSeridi />

      {durum === 'hazir' && kayit ? (
        <View style={st.kimlik}>
          <View style={[st.kimlikCip, { borderColor: DUYGULAR[kayit.duygu].renk }]}>
            <Text style={st.kimlikYazi}>{DUYGULAR[kayit.duygu].emoji} {DUYGULAR[kayit.duygu].ad}</Text>
          </View>
          <View style={st.kimlikCip}><Text style={st.kimlikYazi}>🎼 {NOTA_ADLARI[kayit.ton]} {kayit.mod ? 'majör' : 'minör'}</Text></View>
          <View style={st.kimlikCip}><Text style={st.kimlikYazi}>⏱ {kayit.tempo} BPM</Text></View>
        </View>
      ) : null}

      {durum === 'yukleniyor' ? (
        <View style={st.yukleniyor}>
          <ActivityIndicator color={R.turkuaz} />
          <Text style={st.aciklama}>Ses analizi yükleniyor… (ilk açılışta birkaç saniye sürebilir)</Text>
        </View>
      ) : durum === 'yok' || !kayit ? (
        <View style={st.uyari}>
          <Ionicons name="musical-notes-outline" size={28} color="#ffd166" />
          <Text style={st.uyariYazi}>
            {hata ? `Ses analizi okunamadı: ${hata}` : 'Bu şarkının ses analizi pakette yok (önizlemesi indirilmemiş olabilir). Başka bir şarkı seç.'}
          </Text>
        </View>
      ) : mod === 'gor' ? (
        <GorselKart sarki={secili} kayit={kayit} genislik={G} aktif={calisir} titresim={titresim} guc={guc} />
      ) : mod === 'titresim' ? (
        <Dinle sarki={secili} kayit={kayit} genislik={G} aktif={calisir} titresim={titresim} guc={guc} katmanlar={katmanlar} />
      ) : mod === 'dokun' ? (
        <Dokun sarki={secili} kayit={kayit} genislik={G} guc={guc} aktif={calisir} kaydirmaKilidi={(k) => setKaydirma(!k)} />
      ) : (
        <Ritim sarki={secili} kayit={kayit} genislik={G} aktif={calisir} guc={guc} />
      )}

      {/* Daha güçlü hissetmek için ipuçları */}
      <Pressable onPress={() => setIpucuAcik(!ipucuAcik)} style={st.ipucuKart}>
        <View style={st.ayarSatir}>
          <Text style={st.isikEmoji}>💪</Text>
          <View style={{ flex: 1 }}>
            <Text style={st.ayarAd}>Daha güçlü hissetmek için</Text>
            {!ipucuAcik ? <Text style={st.ayarAlt}>Telefonu nasıl tutarsan titreşim çok daha belirgin olur. Dokun, gör.</Text> : null}
          </View>
          <Ionicons name={ipucuAcik ? 'chevron-up' : 'chevron-down'} size={20} color={R.soluk} />
        </View>
        {ipucuAcik ? (
          <View style={{ gap: 10, marginTop: 12 }}>
            {IPUCLARI.map((i) => (
              <View key={i.baslik} style={st.ipucuSatir}>
                <Text style={st.ipucuEmoji}>{i.emoji}</Text>
                <View style={{ flex: 1 }}>
                  <Text style={st.ipucuBaslik}>{i.baslik}</Text>
                  <Text style={st.ayarAlt}>{i.metin}</Text>
                </View>
              </View>
            ))}
          </View>
        ) : null}
      </Pressable>

      {/* Titreşim ayarları + rehber (her modda geçerli) */}
      <View style={st.ayarKart}>
        <View style={st.ayarSatir}>
          <Ionicons name="phone-portrait-outline" size={20} color={R.turkuaz} />
          <View style={{ flex: 1 }}>
            <Text style={st.ayarAd}>Titreşim dili</Text>
            <Text style={st.ayarAlt}>Her enstrüman farklı hissettirir. Hangilerini hissetmek istediğini seç.</Text>
          </View>
          <Switch value={titresim} onValueChange={setTitresim} trackColor={{ true: R.mor }} />
        </View>
        <View style={st.cipler}>
          <Cip yazi="🥁 Bas davul · GÜM" renk={SERIT_RENK.kick} secili={katmanlar.kick} onPress={() => setKatmanlar((k) => ({ ...k, kick: !k.kick }))} />
          <Cip yazi="👏 Trampet/zil · tık" renk={SERIT_RENK.tiz} secili={katmanlar.tiz} onPress={() => setKatmanlar((k) => ({ ...k, tiz: !k.tiz }))} />
          <Cip yazi="🎸 Bas hattı · vızz" renk={SERIT_RENK.bas} secili={katmanlar.bas} onPress={() => setKatmanlar((k) => ({ ...k, bas: !k.bas }))} />
        </View>
        <View style={[st.cipler, { alignItems: 'center' }]}>
          <Text style={st.ayarAlt}>Güç:</Text>
          {GUCLER.map((g) => <Cip key={g.anahtar} yazi={g.ad} secili={guc === g.anahtar} onPress={() => setGuc(g.anahtar)} />)}
        </View>
        <Pressable onPress={() => setEsikAcik(true)} style={st.esikSatir}>
          <Text style={st.isikEmoji}>🎯</Text>
          <View style={{ flex: 1 }}>
            <Text style={st.ayarAd}>Kişisel hissetme eşiği</Text>
            <Text style={st.ayarAlt}>{esik.ms || esik.ios ? `Ayarlandı: ${esikYazisi(esik)}. Tekrar test etmek için dokun.` : 'Hissedebildiğin en hafif titreşimi bul (1 dk). Tüm titreşimler sana göre ayarlanır.'}</Text>
          </View>
          <Ionicons name="chevron-forward" size={20} color={R.soluk} />
        </Pressable>
        <Text style={[st.ayarAd, { marginTop: 14 }]}>🎓 Titreşim dilini öğren</Text>
        <Text style={st.ayarAlt}>Bir desene dokun, sadece o tekrar etsin. Gözlerini kapatıp hissetmeye odaklan; tanıyana kadar tekrar dokun.</Text>
        <View style={st.rehberIzgara}>
          {REHBER.map((r) => {
            const calan = rehberCalan === r.parca;
            return (
              <Pressable key={r.parca} onPress={() => rehberCal(r.parca)}
                style={[st.rehberKart, { borderColor: calan ? r.renk : R.kartCizgi, backgroundColor: calan ? r.renk + '33' : 'rgba(255,255,255,0.04)' }]}>
                <Text style={st.rehberEmoji}>{r.emoji}</Text>
                <Text style={st.rehberAd}>{r.ad}</Text>
                <Text style={[st.rehberHis, { color: r.renk }]}>{calan ? '📳 hissediliyor…' : r.his}</Text>
              </Pressable>
            );
          })}
        </View>
        <Text style={[st.ayarAlt, { marginTop: 8 }]}>Hiç titremiyorsa: telefon sessiz modda olmasın; Ayarlar → Ses ve titreşim → titreşim ve dokunma titreşimi açık olsun.</Text>
      </View>
      <EsikTesti acik={esikAcik} kapat={() => setEsikAcik(false)} bitti={setEsik} />
      {kayit ? <IsikModu acik={isikAcik} kapat={() => setIsikAcik(false)} sarki={secili} kayit={kayit} titresim={titresim} guc={guc} /> : null}
    </ScrollView>
  );
}

const MOD_ACIKLAMA: Record<ModAnahtar, string> = {
  gor: '🌈 Renkler sesin kalınlığını, dalgalar gücünü, parlamalar ritmi gösterir. O an söylenen söz ekranda. Her vuruşta telefon titrer.',
  titresim: '📳 Her çalgı ayrı titreşir: bas davul GÜM, trampet/zil tık, bas hattı vızz. Altta müzik altyazısı ve yaklaşan vuruşlar.',
  dokun: '✋ Şarkının ses haritasında parmağını gezdir: aşağısı bas, yukarısı tiz. Parmağının altındaki ses ne kadar güçlüyse o kadar titrer.',
  ritim: '🎯 Vuruşları yakalamaya çalış; titreşimli ve titreşimsiz deneyip farkı ölç.',
  ortam: '',
  isik: '',
};

const IPUCLARI = [
  { emoji: '🫀', baslik: 'Göğsüne yasla', metin: 'Telefonu göğüs kemiğinin üstüne yasla. Titreşim kemik yoluyla göğsün geniş bir alanına yayılır; bas davulu en iyi böyle hissedersin.' },
  { emoji: '🪵', baslik: 'Sert bir yüzeye koy', metin: 'Ahşap masaya ekranı yukarı bakacak şekilde koy, iki avucunu masaya yasla. Masa titreşimi büyütür, ellerinle hissedersin.' },
  { emoji: '🤲', baslik: 'İki elinle sıkıca tut', metin: 'Telefonu iki avucunun arasında, parmak uçlarınla değil avuç içinle kavra. Avuç içi titreşime daha duyarlıdır.' },
  { emoji: '📱', baslik: 'Kalın kılıfı çıkar', metin: 'Silikon ve kalın kılıflar titreşimi emer. Mümkünse kılıfsız kullan.' },
  { emoji: '🔋', baslik: 'Güç tasarrufunu kapat', metin: 'Pil tasarruf modu bazı telefonlarda titreşimi zayıflatır ya da tamamen kapatır.' },
];

const st = StyleSheet.create({
  mobilRozet: { color: '#22d3ee', backgroundColor: 'rgba(34,211,238,0.12)', fontSize: 9.5, fontWeight: '800', letterSpacing: 1, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 99, overflow: 'hidden' },
  icerik: { padding: 16, paddingBottom: 40, gap: 12, width: '100%', maxWidth: 560, alignSelf: 'center' },
  ekranBaslik: { color: '#fff', fontSize: 28, fontWeight: '900', letterSpacing: -0.6 },
  modAciklama: { color: 'rgba(244,242,255,0.8)', fontSize: 13, lineHeight: 18, paddingHorizontal: 2 },
  aciklama: { color: R.soluk, fontSize: 13, marginTop: -6, lineHeight: 18 },
  kimlik: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  kimlikCip: { paddingHorizontal: 11, paddingVertical: 6, borderRadius: 99, backgroundColor: 'rgba(255,255,255,0.07)', borderWidth: 1, borderColor: R.kartCizgi },
  kimlikYazi: { color: '#fff', fontSize: 12.5, fontWeight: '700' },
  segment: { flexDirection: 'row', backgroundColor: 'rgba(255,255,255,0.07)', borderRadius: 14, padding: 4 },
  segmentBtn: { flex: 1, flexDirection: 'row', gap: 5, paddingVertical: 10, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  segmentSecili: { backgroundColor: R.mor },
  segmentYazi: { color: R.soluk, fontWeight: '800', fontSize: 12.5 },
  yukleniyor: { alignItems: 'center', gap: 12, paddingVertical: 50 },
  uyari: { flexDirection: 'row', gap: 12, alignItems: 'center', padding: 16, borderRadius: 18, backgroundColor: 'rgba(255,209,102,0.1)', borderWidth: 1, borderColor: 'rgba(255,209,102,0.35)' },
  uyariYazi: { color: '#ffe8b0', flex: 1, fontSize: 13.5, lineHeight: 19 },
  ayarKart: { padding: 14, borderRadius: 18, backgroundColor: R.kart, borderWidth: 1, borderColor: R.kartCizgi, gap: 4 },
  ayarSatir: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  ayarAd: { color: '#fff', fontWeight: '800', fontSize: 15 },
  ayarAlt: { color: R.soluk, fontSize: 12, lineHeight: 16 },
  cipler: { flexDirection: 'row', flexWrap: 'wrap', gap: 7, marginTop: 8 },
  isikBtn: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 18, backgroundColor: 'rgba(255,209,102,0.08)', borderWidth: 1, borderColor: 'rgba(255,209,102,0.35)' },
  isikEmoji: { fontSize: 26 },
  ipucuKart: { padding: 14, borderRadius: 18, backgroundColor: R.kart, borderWidth: 1, borderColor: R.kartCizgi },
  ipucuSatir: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  ipucuEmoji: { fontSize: 22, width: 30 },
  ipucuBaslik: { color: '#fff', fontWeight: '800', fontSize: 14 },
  esikSatir: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 14, padding: 12, borderRadius: 14, backgroundColor: 'rgba(126,232,250,0.07)', borderWidth: 1, borderColor: 'rgba(126,232,250,0.3)' },
  rehberIzgara: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 },
  rehberKart: { flexBasis: '47%', flexGrow: 1, borderWidth: 1.5, borderRadius: 16, padding: 12, gap: 2 },
  rehberEmoji: { fontSize: 24 },
  rehberAd: { color: '#fff', fontWeight: '800', fontSize: 14 },
  rehberHis: { fontWeight: '800', fontSize: 12.5 },
  rehberBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: R.pembe, paddingVertical: 11, borderRadius: 14, marginTop: 12 },
  rehberYazi: { color: '#fff', fontWeight: '800', fontSize: 14 },
  rehberDurum: { color: R.turkuaz, fontWeight: '800', fontSize: 15, marginTop: 10, textAlign: 'center' },
});
