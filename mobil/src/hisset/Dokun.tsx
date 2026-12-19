// Dokun.tsx: Hisset > Dokunarak hisset
//
// İki mod:
//  🎵 Canlı   : Şarkı kesintisiz çalar, ses haritası şelale gibi sağdan sola akar.
//               Parmağın YÜKSEKLİĞİ frekansı seçer (aşağı = bas, yukarı = tiz).
//               Telefon, ŞU AN çalan anın o frekanstaki yoğunluğu kadar titrer;
//               bas bölgesinde her bas davulda "GÜM", tiz bölgesinde her zilde "tık".
//               Parmak bir "frekans filtresi" gibidir: aynı şarkının basını ya da vokalini
//               ayrı ayrı hissetmeyi sağlar. (Model Human Cochlea'daki "frekans bantlarını
//               ayrı kanallarda hissettirme" fikrinin tek parmakla yapılan hali.)
//  🗺️ Keşfet : Şarkının tüm haritası sabit durur; parmakla gezilerek "okunur".
//               Parmağın altındaki yoğunluk kadar titreşim. Kaldırınca "Buradan çal".

import React, { memo, useEffect, useMemo, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { G, Line, Path, Rect, Text as SvgText } from 'react-native-svg';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useIlerleme, useOynatici } from '../durum';
import { Sarki } from '../veri';
import { R, DEGRADE } from '../tema';
import { Guc, dokunmaTitret, kickTitret, tizTitret } from '../titresim';
import { HissetKaydi, SPEK_ADIM, SPEK_BANT, SPEK_KARE, aktifAltyazi, altyaziMetni, bantHz, spekDeger } from './kayit';
import { OlayIsaretcisi, ZamanTahmini } from './zaman';

// "magma" benzeri renk skalası: koyu mor -> pembe -> turuncu -> açık sarı (16 seviye)
const DURAKLAR: [number, number, number][] = [[12, 8, 32], [59, 15, 112], [140, 41, 129], [222, 73, 104], [254, 159, 109], [252, 253, 191]];
export const RENKLER = Array.from({ length: 16 }, (_, i) => {
  const p = (i / 15) * (DURAKLAR.length - 1), k = Math.min(Math.floor(p), DURAKLAR.length - 2), a = p - k;
  const c = DURAKLAR[k].map((v, j) => Math.round(v + (DURAKLAR[k + 1][j] - v) * a));
  return `rgb(${c[0]},${c[1]},${c[2]})`;
});

const bolge = (bant: number) => {
  const f = bantHz(bant);
  if (f < 150) return { ad: 'Derin bas', alt: 'bas davul, bas gitar', emoji: '🥁' };
  if (f < 350) return { ad: 'Bas', alt: 'bas hattı, erkek vokalin alt sesleri', emoji: '🎸' };
  if (f < 1200) return { ad: 'Orta', alt: 'vokal, melodi, gitar', emoji: '🎤' };
  if (f < 3500) return { ad: 'Üst orta', alt: 'vokalin parlaklığı, trampet', emoji: '✨' };
  return { ad: 'Tiz', alt: 'zil, tıslama, parlaklık', emoji: '👏' };
};
const sure = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
// bant sınırları (bas davul hissi ~350 Hz altında, zil hissi ~2 kHz üstünde)
const BAS_UST = (() => { let b = 0; while (b < SPEK_BANT && bantHz(b) < 350) b++; return b; })();
const TIZ_ALT = (() => { let b = 0; while (b < SPEK_BANT && bantHz(b) < 2000) b++; return b; })();

/** Spektrogram resmi: her renk seviyesi için TEK bir Path (4800 kare yerine 15 eleman, hızlı) */
const Resim = memo(function Resim({ kayit, W, H }: { kayit: HissetKaydi; W: number; H: number }) {
  const yollar = useMemo(() => {
    const cw = W / SPEK_KARE, ch = H / SPEK_BANT;
    const d: string[][] = Array.from({ length: 16 }, () => []);
    for (let k = 0; k < SPEK_KARE; k++) {
      for (let b = 0; b < SPEK_BANT; b++) {
        const v = kayit.spek[k * SPEK_BANT + b];
        if (!v) continue;
        const x = (k * cw).toFixed(1), y = (H - (b + 1) * ch).toFixed(1);
        d[v].push(`M${x} ${y}h${(cw + 0.6).toFixed(1)}v${(ch + 0.6).toFixed(1)}h-${(cw + 0.6).toFixed(1)}z`);
      }
    }
    return d.map((parca) => parca.join(''));
  }, [kayit, W, H]);
  return (
    <Svg width={W} height={H}>
      <Rect x={0} y={0} width={W} height={H} fill={RENKLER[0]} />
      {yollar.map((d, i) => (d ? <Path key={i} d={d} fill={RENKLER[i]} /> : null))}
    </Svg>
  );
});

/** t anında, bir bant çevresindeki (parmak ucu genişliği) en güçlü yoğunluk; kareler arası yumuşatılmış */
function anlikYogunluk(kayit: HissetKaydi, t: number, bant: number) {
  const k = Math.max(0, Math.min(SPEK_KARE - 1, t / SPEK_ADIM - 0.5));
  const k0 = Math.floor(k), k1 = Math.min(k0 + 1, SPEK_KARE - 1), a = k - k0;
  let v = 0;
  for (let db = -1; db <= 1; db++) {
    const b = bant + db;
    if (b < 0 || b >= SPEK_BANT) continue;
    const deger = spekDeger(kayit, k0, b) * (1 - a) + spekDeger(kayit, k1, b) * a;
    v = Math.max(v, deger * (db ? 0.85 : 1));
  }
  return v;
}

type Props = { sarki: Sarki; kayit: HissetKaydi; genislik: number; guc: Guc; aktif: boolean; kaydirmaKilidi: (kilit: boolean) => void };

export function Dokun(props: Props) {
  const [mod, setMod] = useState<'canli' | 'kesfet'>('canli');
  return (
    <View style={{ gap: 12 }}>
      <View style={st.altSegment}>
        <Pressable onPress={() => setMod('canli')} style={[st.altBtn, mod === 'canli' && st.altSecili]}>
          <Text style={[st.altYazi, mod === 'canli' && { color: '#fff' }]}>🎵 Canlı (şarkıyla birlikte)</Text>
        </Pressable>
        <Pressable onPress={() => setMod('kesfet')} style={[st.altBtn, mod === 'kesfet' && st.altSecili]}>
          <Text style={[st.altYazi, mod === 'kesfet' && { color: '#fff' }]}>🗺️ Haritayı keşfet</Text>
        </Pressable>
      </View>
      {mod === 'canli' ? <Canli {...props} /> : <Kesfet {...props} />}
    </View>
  );
}

// =====================================================================================
// 🎵 CANLI
// =====================================================================================
const GECMIS = 1.5, GELECEK = 4.5;           // ekranda görünen pencere (sn)

function Canli({ sarki, kayit, genislik, guc, aktif, kaydirmaKilidi }: Props) {
  const W = genislik, H = Math.round(genislik * 1.15);
  const pxSn = W / (GECMIS + GELECEK);       // saniye başına piksel
  const simdiX = GECMIS * pxSn;              // "şu an" çizgisinin yeri
  const { oynatici, calanId, caliyor, yukleniyor, cal, durdur } = useOynatici();
  const buCaliyor = calanId === sarki.id && caliyor;

  const [t, setT] = useState(0);
  const [parmakY, setParmakY] = useState<number | null>(null);
  const [anlik, setAnlik] = useState(0);      // parmağın altındaki o anki yoğunluk (gösterge)
  const [vurus, setVurus] = useState<{ tur: 'kick' | 'tiz'; zaman: number } | null>(null);
  const parmak = useRef<number | null>(null);
  const ayar = useRef({ guc });
  ayar.current = { guc };

  const bantY = (y: number) => Math.max(0, Math.min(SPEK_BANT - 1, Math.floor(((H - y) / H) * SPEK_BANT)));

  // Döngü: müzikle eş zamanlı titreşim. Parmak koyulduğu bandın ŞU ANKİ yoğunluğu titreşime dönüşür.
  useEffect(() => {
    if (!aktif) return;
    let canli = true, sonraki = 0, sonCizim = 0;
    const zaman = new ZamanTahmini();
    const kickI = new OlayIsaretcisi(kayit.kick.map((o) => o.t));
    const tizI = new OlayIsaretcisi(kayit.tiz.map((o) => o.t));
    const dongu = () => {
      if (!canli) return;
      const { t: z, oynuyor, simdi } = zaman.oku(oynatici, calanId === sarki.id);
      const yeniKick = kickI.ilerle(z), yeniTiz = tizI.ilerle(z);
      const y = parmak.current;
      let v = 0;
      if (y !== null && oynuyor) {
        const b = bantY(y);
        v = anlikYogunluk(kayit, z, b);
        // 1) vuruşlar: parmak bas bölgesindeyse bas davul, tiz bölgesindeyse zil ayrıca vurgulanır
        if (yeniKick.length && b < BAS_UST + 2) {
          const ms = kickTitret(kayit.kick[yeniKick[yeniKick.length - 1]].g, ayar.current.guc);
          sonraki = simdi + ms + 25;
          setVurus({ tur: 'kick', zaman: simdi });
        } else if (yeniTiz.length && b >= TIZ_ALT - 2 && simdi >= sonraki - 30) {
          const ms = tizTitret(kayit.tiz[yeniTiz[yeniTiz.length - 1]].g, ayar.current.guc);
          sonraki = simdi + ms + 25;
          setVurus({ tur: 'tiz', zaman: simdi });
        } else if (simdi >= sonraki) {
          // 2) sürekli doku: yoğunluk kadar kısa nabızlar (yoğun yerde sık ve uzun, sakin yerde seyrek ve kısa)
          const ms = dokunmaTitret(v, ayar.current.guc);
          sonraki = simdi + (ms ? Math.max(55, ms + 30) : 40);
        }
      }
      if (simdi - sonCizim > 33) { sonCizim = simdi; setT(z); setAnlik(v); }
      requestAnimationFrame(dongu);
    };
    requestAnimationFrame(dongu);
    return () => { canli = false; };
  }, [aktif, kayit, oynatici, calanId, sarki.id, H]); // eslint-disable-line react-hooks/exhaustive-deps

  const birak = () => { parmak.current = null; setParmakY(null); kaydirmaKilidi(false); };
  const b = parmakY !== null ? bantY(parmakY) : null;
  const bilgi = b !== null ? bolge(b) : null;
  const vurusTaze = vurus && Date.now() - vurus.zaman < 180;
  const altyazi = aktifAltyazi(kayit, t);

  return (
    <View style={{ gap: 12 }}>
      <View style={st.ipucu}>
        <Text style={st.ipucuYazi}>
          ▶ Şarkıyı başlat, sonra parmağını ekranda <Text style={st.vurgu}>tut</Text>. Parmağın{' '}
          <Text style={st.vurgu}>yüksekliği</Text> neyi hissedeceğini seçer: <Text style={st.vurgu}>aşağıda bas ve davul</Text>,{' '}
          <Text style={st.vurgu}>yukarıda vokal ve ziller</Text>. Titreşim, o an çalan sesin gücünü takip eder.
        </Text>
      </View>

      <View
        style={[st.yuzey, { width: W, height: H }]}
        onStartShouldSetResponder={() => true}
        onMoveShouldSetResponder={() => true}
        onResponderTerminationRequest={() => false}
        onResponderGrant={(e) => { kaydirmaKilidi(true); parmak.current = e.nativeEvent.locationY; setParmakY(e.nativeEvent.locationY); }}
        onResponderMove={(e) => { const y = Math.max(0, Math.min(H - 1, e.nativeEvent.locationY)); parmak.current = y; setParmakY(y); }}
        onResponderRelease={birak}
        onResponderTerminate={birak}
      >
        {/* akan ses haritası: tüm şarkı tek resim, sadece kaydırılıyor (hızlı) */}
        <View pointerEvents="none" style={{ position: 'absolute', left: simdiX - t * pxSn, top: 0 }}>
          <Resim kayit={kayit} W={30 * pxSn} H={H} />
        </View>
        <Svg width={W} height={H} pointerEvents="none" style={StyleSheet.absoluteFill}>
          {/* geçmiş kısmı karart */}
          <Rect x={0} y={0} width={simdiX} height={H} fill="#000" fillOpacity={0.45} />
          {/* bas ve tiz bölge sınırları */}
          <Line x1={0} y1={H - (BAS_UST / SPEK_BANT) * H} x2={W} y2={H - (BAS_UST / SPEK_BANT) * H} stroke="#fff" strokeOpacity={0.18} strokeDasharray="3,5" />
          <Line x1={0} y1={H - (TIZ_ALT / SPEK_BANT) * H} x2={W} y2={H - (TIZ_ALT / SPEK_BANT) * H} stroke="#fff" strokeOpacity={0.18} strokeDasharray="3,5" />
          {/* parmağın seçtiği bant: parlak yatay şerit */}
          {b !== null ? (
            <G>
              <Rect x={0} y={H - ((b + 2) / SPEK_BANT) * H} width={W} height={(3 / SPEK_BANT) * H} fill="#fff" fillOpacity={0.08 + 0.25 * anlik} />
              <Line x1={0} y1={parmakY!} x2={W} y2={parmakY!} stroke="#fff" strokeOpacity={0.6} />
            </G>
          ) : null}
          {/* şu an çizgisi + parmak noktası */}
          <Line x1={simdiX} y1={0} x2={simdiX} y2={H} stroke="#7ee8fa" strokeWidth={3} />
          {parmakY !== null ? (
            <Rect x={simdiX - 22 - 18 * anlik} y={parmakY - 22 - 18 * anlik} width={44 + 36 * anlik} height={44 + 36 * anlik}
              rx={22 + 18 * anlik} fill={vurusTaze ? (vurus!.tur === 'kick' ? '#ff6a88' : '#ffd166') : '#fff'} fillOpacity={0.25 + 0.5 * anlik}
              stroke="#fff" strokeWidth={2} />
          ) : null}
          <SvgText x={8} y={18} fill="#fff" fillOpacity={0.75} fontSize={12} fontWeight="700">👏 TİZ</SvgText>
          <SvgText x={8} y={H - (TIZ_ALT / SPEK_BANT) * H + 16} fill="#fff" fillOpacity={0.6} fontSize={11} fontWeight="700">🎤 VOKAL / MELODİ</SvgText>
          <SvgText x={8} y={H - 10} fill="#fff" fillOpacity={0.75} fontSize={12} fontWeight="700">🥁 BAS / DAVUL</SvgText>
          <SvgText x={simdiX + 6} y={H - 34} fill="#7ee8fa" fontSize={12} fontWeight="800">ŞU AN · {sure(t)}</SvgText>
        </Svg>

        {/* altyazı */}
        {altyazi && buCaliyor ? (
          <View pointerEvents="none" style={st.altyazi}>
            {altyazi.olaylar.map((a, i) => { const m = altyaziMetni(a); return <Text key={i} style={st.altyaziYazi}>{m.emoji} {m.metin}</Text>; })}
          </View>
        ) : null}

        {!buCaliyor ? (
          <Pressable onPress={() => cal(sarki, t > 28)} style={st.baslat}>
            <LinearGradient colors={DEGRADE} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={st.baslatIc}>
              <Ionicons name={yukleniyor && calanId === sarki.id ? 'hourglass-outline' : 'play'} size={30} color="#fff" style={{ marginLeft: 4 }} />
            </LinearGradient>
            <Text style={st.baslatYazi}>{t > 0.5 ? 'Devam et' : 'Şarkıyı başlat'}</Text>
          </Pressable>
        ) : null}
      </View>

      {/* gösterge */}
      <View style={st.bilgi}>
        {bilgi ? (
          <>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Text style={st.bilgiBolge}>{bilgi.emoji} {bilgi.ad}</Text>
              <Text style={st.bilgiHz}>~{Math.round(bantHz(b!))} Hz</Text>
            </View>
            <Text style={st.bilgiAlt}>Bu bölgede: {bilgi.alt}</Text>
            <View style={st.yogunlukKutu}>
              <View style={[st.yogunlukDolu, { width: `${anlik * 100}%`, backgroundColor: RENKLER[Math.round(anlik * 15)] }]} />
            </View>
            <Text style={st.bilgiAlt}>
              {buCaliyor ? `Şu an bu frekansta ses gücü: %${Math.round(anlik * 100)}${anlik < 0.22 ? ' (sessiz, titreşim yok)' : ''}` : 'Titreşim için şarkıyı başlat.'}
            </Text>
          </>
        ) : (
          <Text style={st.bilgiAlt}>Parmağını haritanın üzerinde tut. Aşağıya inince basın, yukarı çıkınca vokalin ve zillerin titreşimini hissedersin. Parmağını kaldırınca şarkı çalmaya devam eder.</Text>
        )}
      </View>
      {buCaliyor ? (
        <Pressable onPress={durdur} style={st.durdur}><Ionicons name="pause" size={16} color="#fff" /><Text style={st.durdurYazi}>Duraklat</Text></Pressable>
      ) : null}
      {Platform.OS === 'web' ? <Text style={st.bilgiAlt}>Not: tarayıcıda titreşim yok, telefonda dene.</Text> : null}
    </View>
  );
}

// =====================================================================================
// 🗺️ KEŞFET (sabit harita)
// =====================================================================================
function Kesfet({ sarki, kayit, genislik, guc, kaydirmaKilidi }: Props) {
  const W = genislik, H = Math.round(genislik * 1.1);
  const { oynatici, calanId, cal } = useOynatici();
  const [parmak, setParmak] = useState<{ x: number; y: number } | null>(null);
  const [sonKonum, setSonKonum] = useState<number | null>(null);
  const konum = useRef<{ x: number; y: number } | null>(null);
  const ayar = useRef({ guc });
  ayar.current = { guc };

  const hucre = (x: number, y: number) => {
    const k = Math.max(0, Math.min(SPEK_KARE - 1, Math.floor((x / W) * SPEK_KARE)));
    const b = Math.max(0, Math.min(SPEK_BANT - 1, Math.floor(((H - y) / H) * SPEK_BANT)));
    return { k, b, v: anlikYogunluk(kayit, (k + 0.5) * SPEK_ADIM, b), t: (k + 0.5) * SPEK_ADIM };
  };

  // Parmak ekrandayken (hareket etmese bile) yoğunluk kadar titreşim nabzı
  useEffect(() => {
    if (!parmak) return;
    let iptal = false, zamanlayici: ReturnType<typeof setTimeout>;
    const nabiz = () => {
      if (iptal || !konum.current) return;
      const ms = dokunmaTitret(hucre(konum.current.x, konum.current.y).v, ayar.current.guc);
      zamanlayici = setTimeout(nabiz, Math.max(70, ms + 25));
    };
    nabiz();
    return () => { iptal = true; clearTimeout(zamanlayici); };
  }, [parmak !== null, kayit]); // eslint-disable-line react-hooks/exhaustive-deps

  const bas = (x: number, y: number) => {
    const p = { x: Math.max(0, Math.min(W - 1, x)), y: Math.max(0, Math.min(H - 1, y)) };
    konum.current = p;
    setParmak(p);
  };
  const birak = () => {
    if (konum.current) setSonKonum(hucre(konum.current.x, konum.current.y).t);
    konum.current = null;
    setParmak(null);
    kaydirmaKilidi(false);
  };
  const buradanCal = async (t: number) => {
    try {
      if (calanId !== sarki.id) await cal(sarki);
      await oynatici.seekTo(Math.max(0, t - 0.5));
      oynatici.play();
    } catch {}
  };

  const bilgi = parmak ? hucre(parmak.x, parmak.y) : null;
  const altyazi = bilgi ? aktifAltyazi(kayit, bilgi.t) : null;
  const bl = bilgi ? bolge(bilgi.b) : null;

  return (
    <View style={{ gap: 12 }}>
      <View style={st.ipucu}>
        <Text style={st.ipucuYazi}>🗺️ Şarkının tamamı tek haritada: soldan sağa zaman, aşağıda bas, yukarıda tiz. Parmağını gezdir, <Text style={st.vurgu}>parlak</Text> yerler güçlü titrer. Parmağını kaldırınca o noktadan çalabilirsin.</Text>
      </View>
      <View style={{ height: 22 }}>
        {kayit.altyazi.filter((a) => a.kod !== 0).map((a, i) => (
          <Text key={i} style={[st.bolumIsaret, { left: Math.min(W - 18, (a.t / 30) * W - 9) }]}>{altyaziMetni(a).emoji}</Text>
        ))}
      </View>
      <View
        style={[st.yuzey, { width: W, height: H, marginTop: -6 }]}
        onStartShouldSetResponder={() => true}
        onMoveShouldSetResponder={() => true}
        onResponderTerminationRequest={() => false}
        onResponderGrant={(e) => { kaydirmaKilidi(true); bas(e.nativeEvent.locationX, e.nativeEvent.locationY); }}
        onResponderMove={(e) => bas(e.nativeEvent.locationX, e.nativeEvent.locationY)}
        onResponderRelease={birak}
        onResponderTerminate={birak}
      >
        <View pointerEvents="none"><Resim kayit={kayit} W={W} H={H} /></View>
        <Svg width={W} height={H} pointerEvents="none" style={StyleSheet.absoluteFill}>
          <OynatmaCizgisi sarkiId={sarki.id} W={W} H={H} />
          {bilgi && parmak ? (
            <G>
              <Line x1={parmak.x} y1={0} x2={parmak.x} y2={H} stroke="#fff" strokeOpacity={0.5} strokeDasharray="4,4" />
              <Line x1={0} y1={parmak.y} x2={W} y2={parmak.y} stroke="#fff" strokeOpacity={0.5} strokeDasharray="4,4" />
              <Rect x={parmak.x - 26} y={parmak.y - 26} width={52} height={52} rx={26} fill="none" stroke="#fff" strokeWidth={3} strokeOpacity={0.4 + 0.6 * bilgi.v} />
            </G>
          ) : null}
          <SvgText x={8} y={18} fill="#fff" fillOpacity={0.7} fontSize={12} fontWeight="700">👏 TİZ</SvgText>
          <SvgText x={8} y={H - 10} fill="#fff" fillOpacity={0.7} fontSize={12} fontWeight="700">🥁 BAS</SvgText>
          {[10, 20].map((s) => (
            <SvgText key={s} x={(s / 30) * W} y={H - 10} fill="#fff" fillOpacity={0.55} fontSize={11} textAnchor="middle">{s} sn</SvgText>
          ))}
        </Svg>
      </View>

      <View style={st.bilgi}>
        {bilgi && bl ? (
          <>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Text style={st.bilgiZaman}>⏱ {sure(bilgi.t)}</Text>
              <Text style={st.bilgiHz}>~{Math.round(bantHz(bilgi.b))} Hz</Text>
            </View>
            <Text style={st.bilgiBolge}>{bl.emoji} {bl.ad} · {bl.alt}</Text>
            <View style={st.yogunlukKutu}>
              <View style={[st.yogunlukDolu, { width: `${bilgi.v * 100}%`, backgroundColor: RENKLER[Math.round(bilgi.v * 15)] }]} />
            </View>
            <Text style={st.bilgiAlt}>Yoğunluk: %{Math.round(bilgi.v * 100)}{bilgi.v < 0.22 ? ' (sessiz, titreşim yok)' : ''}</Text>
            {altyazi ? altyazi.olaylar.map((a, i) => { const m = altyaziMetni(a); return <Text key={i} style={st.bilgiAltyazi}>{m.emoji} {m.metin}</Text>; }) : null}
          </>
        ) : sonKonum !== null ? (
          <Pressable onPress={() => buradanCal(sonKonum)} style={st.buradan}>
            <Ionicons name="play" size={18} color="#fff" />
            <Text style={st.buradanYazi}>Buradan çal ({sure(sonKonum)})</Text>
          </Pressable>
        ) : (
          <Text style={st.bilgiAlt}>Haritaya dokun: o anın zamanı, frekansı ve yoğunluğu burada yazacak. Üstteki işaretler şarkının bölümleri (🥁 davul girdi, 🔥 doruk, 🌙 sakinleşti…).</Text>
        )}
      </View>
    </View>
  );
}

/** Şarkı çalarken haritada ilerleyen dikey çizgi */
function OynatmaCizgisi({ sarkiId, W, H }: { sarkiId: number; W: number; H: number }) {
  const ilerleme = useIlerleme();
  const { calanId } = useOynatici();
  if (calanId !== sarkiId || ilerleme <= 0) return null;
  const x = ilerleme * W;
  return <Line x1={x} y1={0} x2={x} y2={H} stroke="#7ee8fa" strokeWidth={2} />;
}

const st = StyleSheet.create({
  altSegment: { flexDirection: 'row', gap: 6 },
  altBtn: { flex: 1, paddingVertical: 9, borderRadius: 12, alignItems: 'center', borderWidth: 1, borderColor: R.kartCizgi, backgroundColor: 'rgba(255,255,255,0.04)' },
  altSecili: { backgroundColor: 'rgba(126,232,250,0.18)', borderColor: R.turkuaz },
  altYazi: { color: R.soluk, fontWeight: '800', fontSize: 12.5 },
  ipucu: { backgroundColor: 'rgba(126,232,250,0.08)', borderColor: 'rgba(126,232,250,0.3)', borderWidth: 1, borderRadius: 14, padding: 11 },
  ipucuYazi: { color: R.yazi, fontSize: 13, lineHeight: 19 },
  vurgu: { color: '#fff', fontWeight: '800' },
  bolumIsaret: { position: 'absolute', top: 0, fontSize: 15 },
  yuzey: { borderRadius: 18, overflow: 'hidden', backgroundColor: RENKLER[0] },
  altyazi: { position: 'absolute', top: 30, left: 12, right: 12, backgroundColor: 'rgba(0,0,0,0.6)', borderRadius: 12, paddingVertical: 7, paddingHorizontal: 10 },
  altyaziYazi: { color: '#fff', fontSize: 14.5, fontWeight: '800', textAlign: 'center' },
  baslat: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center', gap: 10, backgroundColor: 'rgba(0,0,0,0.35)' },
  baslatIc: { width: 76, height: 76, borderRadius: 38, alignItems: 'center', justifyContent: 'center' },
  baslatYazi: { color: '#fff', fontWeight: '800', fontSize: 15 },
  bilgi: { padding: 14, borderRadius: 18, backgroundColor: R.kart, borderWidth: 1, borderColor: R.kartCizgi, gap: 5, minHeight: 110 },
  bilgiZaman: { color: '#fff', fontSize: 22, fontWeight: '900' },
  bilgiHz: { color: R.turkuaz, fontSize: 15, fontWeight: '800' },
  bilgiBolge: { color: '#fff', fontSize: 16, fontWeight: '800' },
  yogunlukKutu: { height: 12, borderRadius: 6, backgroundColor: 'rgba(255,255,255,0.08)', overflow: 'hidden', marginTop: 4 },
  yogunlukDolu: { height: 12, borderRadius: 6 },
  bilgiAlt: { color: R.soluk, fontSize: 12.5, lineHeight: 17 },
  bilgiAltyazi: { color: '#ffe8b0', fontSize: 14, fontWeight: '700', marginTop: 4 },
  durdur: { flexDirection: 'row', gap: 6, alignSelf: 'center', alignItems: 'center', paddingHorizontal: 18, paddingVertical: 9, borderRadius: 99, backgroundColor: 'rgba(255,255,255,0.1)' },
  durdurYazi: { color: '#fff', fontWeight: '700' },
  buradan: { flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: R.mor, borderRadius: 14, paddingVertical: 14 },
  buradanYazi: { color: '#fff', fontWeight: '800', fontSize: 15 },
});
