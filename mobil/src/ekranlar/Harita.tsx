// Harita.tsx: tüm şarkılar PCA ile 2 boyutta. Yakın noktalar ses olarak benzer.

import React, { memo, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Svg, { Circle, G, Line, Path } from 'react-native-svg';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { useSecim } from '../durum';
import { KATEGORILER, SARKILAR, Sarki, istatistik } from '../veri';
import { R, katRenk, kumeRenk } from '../tema';
import { Baslik, Cip, HataSeridi, Kart, OynatButonu, Rozet } from '../bilesenler/ortak';
import { SeciliCubuk } from '../bilesenler/SeciliCubuk';

type Mod = 'kategori' | 'kume';

// PCA koordinatlarının sınırları (%1 - %99, uç noktalar haritayı sıkıştırmasın)
function sinir(dizi: number[]) {
  const s = [...dizi].sort((a, b) => a - b);
  const alt = s[Math.floor(s.length * 0.01)], ust = s[Math.ceil(s.length * 0.99) - 1];
  const pay = (ust - alt) * 0.06;
  return [alt - pay, ust + pay] as const;
}
const [XMIN, XMAX] = sinir(SARKILAR.map((s) => s.x));
const [YMIN, YMAX] = sinir(SARKILAR.map((s) => s.y));

// Performans: 5000+ noktayı tek tek <Circle> yerine her renk için TEK bir <Path> olarak çiziyoruz.
const Noktalar = memo(function Noktalar({ G: gen, Y: yuk, mod, vurgu }: { G: number; Y: number; mod: Mod; vurgu: string | null }) {
  const r = SARKILAR.length > 2000 ? 2.3 : 3.4;
  const gruplar = useMemo(() => {
    const m = new Map<string, { renk: string; d: string[] }>();
    for (const s of SARKILAR) {
      const etiket = mod === 'kategori' ? s.k : String(s.ku);
      if (!m.has(etiket)) m.set(etiket, { renk: mod === 'kategori' ? katRenk(s.k) : kumeRenk(s.ku), d: [] });
      const x = ((s.x - XMIN) / (XMAX - XMIN)) * gen, y = (1 - (s.y - YMIN) / (YMAX - YMIN)) * yuk;
      m.get(etiket)!.d.push(`M${(x - r).toFixed(1)} ${y.toFixed(1)}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`);
    }
    return [...m.entries()].map(([etiket, g]) => ({ etiket, renk: g.renk, d: g.d.join('') }));
  }, [gen, yuk, mod, r]);
  // vurgulanan grup en üstte çizilsin
  const sirali = vurgu ? [...gruplar.filter((g) => g.etiket !== vurgu), ...gruplar.filter((g) => g.etiket === vurgu)] : gruplar;
  return (
    <G>
      {sirali.map((g) => {
        const soluk = vurgu !== null && vurgu !== g.etiket;
        return <Path key={g.etiket} d={g.d} fill={g.renk} fillOpacity={soluk ? 0.08 : 0.78} />;
      })}
    </G>
  );
});

function yildiz(cx: number, cy: number, r: number) {
  let d = '';
  for (let i = 0; i < 10; i++) {
    const a = (Math.PI / 5) * i - Math.PI / 2;
    const rr = i % 2 === 0 ? r : r * 0.45;
    d += `${i === 0 ? 'M' : 'L'}${cx + Math.cos(a) * rr},${cy + Math.sin(a) * rr}`;
  }
  return d + 'Z';
}

export function Harita(_: { aktif?: boolean }) {
  const { width } = useWindowDimensions();
  const G0 = Math.min(width, 560) - 32 - 2;
  const Y0 = G0 * 1.05;
  const { secili, sec } = useSecim();
  const [mod, setMod] = useState<Mod>('kategori');
  const [vurgu, setVurgu] = useState<string | null>(null);
  const [dokunulan, setDokunulan] = useState<Sarki | null>(null);

  const px = (s: Sarki) => ((s.x - XMIN) / (XMAX - XMIN)) * G0;
  const py = (s: Sarki) => (1 - (s.y - YMIN) / (YMAX - YMIN)) * Y0;

  const dokun = (lx: number, ly: number) => {
    let enIyi: Sarki | null = null, enAz = 26 * 26;
    for (const s of SARKILAR) {
      const dx = px(s) - lx, dy = py(s) - ly, d = dx * dx + dy * dy;
      if (d < enAz) { enAz = d; enIyi = s; }
    }
    setDokunulan(enIyi);
  };

  const lejant = mod === 'kategori'
    ? KATEGORILER.map((k) => ({ anahtar: k, yazi: k, renk: katRenk(k) }))
    : istatistik.kumeler.map((k) => ({ anahtar: String(k), yazi: `Küme ${k}`, renk: kumeRenk(k) }));

  return (
    <ScrollView contentContainerStyle={st.icerik} showsVerticalScrollIndicator={false}>
      <Text style={st.ekranBaslik}>Müzik Haritası</Text>
      <Text style={st.aciklama}>Her nokta bir şarkı. Birbirine yakın noktalar ses olarak benzer. 33 özellik PCA ile 2 boyuta indirildi. Noktalara dokun!</Text>
      <SeciliCubuk />
      <HataSeridi />

      <View style={st.segment}>
        {(['kategori', 'kume'] as Mod[]).map((m) => (
          <Pressable key={m} onPress={() => { setMod(m); setVurgu(null); }} style={[st.segmentBtn, mod === m && st.segmentSecili]}>
            <Text style={[st.segmentYazi, mod === m && { color: '#fff' }]}>{m === 'kategori' ? 'Kategori' : 'Ses kümesi (K-Means)'}</Text>
          </Pressable>
        ))}
      </View>

      <View style={st.haritaKutu}>
        <Pressable onPress={(e) => dokun(e.nativeEvent.locationX, e.nativeEvent.locationY)}>
          <Svg width={G0} height={Y0}>
            <Line x1={G0 / 2} y1={0} x2={G0 / 2} y2={Y0} stroke="rgba(255,255,255,0.06)" />
            <Line x1={0} y1={Y0 / 2} x2={G0} y2={Y0 / 2} stroke="rgba(255,255,255,0.06)" />
            <Noktalar G={G0} Y={Y0} mod={mod} vurgu={vurgu} />
            {dokunulan ? <Circle cx={px(dokunulan)} cy={py(dokunulan)} r={9} fill="none" stroke="#fff" strokeWidth={2} /> : null}
            <Path d={yildiz(px(secili), py(secili), 13)} fill="#fff" stroke="#000" strokeWidth={1} />
          </Svg>
        </Pressable>
        <Text style={[st.eksen, { bottom: 6, right: 10 }]}>PCA 1 →</Text>
        <Text style={[st.eksen, { top: 8, left: 10 }]}>↑ PCA 2</Text>
      </View>

      {dokunulan ? (
        <View style={st.dokunulanKart}>
          <Image source={dokunulan.kp} style={st.dkKapak} />
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={st.dkAd} numberOfLines={1}>{dokunulan.s}</Text>
            <Text style={st.dkSanatci} numberOfLines={1}>{dokunulan.a} · Küme {dokunulan.ku}</Text>
            <Rozet kategori={dokunulan.k} kucuk />
          </View>
          <OynatButonu sarki={dokunulan} boyut={40} />
          <Pressable onPress={() => { sec(dokunulan); setDokunulan(null); }} style={st.secBtn}>
            <Ionicons name="star" size={16} color={R.arka1} />
          </Pressable>
        </View>
      ) : (
        <Text style={st.ipucu}>★ seçili şarkı · Bir lejanta dokunarak o grubu öne çıkar</Text>
      )}

      <View style={st.lejant}>
        {lejant.map((l) => (
          <Cip key={l.anahtar} yazi={l.yazi} renk={l.renk} secili={vurgu === l.anahtar}
            onPress={() => setVurgu(vurgu === l.anahtar ? null : l.anahtar)} />
        ))}
      </View>

      <Baslik alt={`Her çubuk bir kümenin içindeki türlerin yüzdesi. Kümeler ile türlerin örtüşmesi (ARI): ${istatistik.ozet.ari.toFixed(2)}  (1 = tam örtüşme, 0 = rastgele)`}>
        Kümeler hangi türlerden oluşuyor?
      </Baslik>
      <Kart style={{ gap: 12 }}>
        {istatistik.kumeler.map((k, i) => {
          const satir = istatistik.capraz[i];
          const enCok = satir.map((v, j) => ({ v, k: KATEGORILER[j] })).filter((x) => x.v > 0).sort((a, b) => b.v - a.v);
          return (
            <View key={k}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 5 }}>
                <View style={[st.kumeNokta, { backgroundColor: kumeRenk(k) }]} />
                <Text style={st.kumeAd}>Küme {k}</Text>
                <Text style={st.kumeIlk} numberOfLines={1}>{enCok.slice(0, 2).map((x) => `${x.k} %${x.v}`).join(' · ')}</Text>
              </View>
              <View style={st.yigin}>
                {enCok.map((x) => (
                  <View key={x.k} style={{ flex: x.v, backgroundColor: katRenk(x.k) }} />
                ))}
              </View>
            </View>
          );
        })}
      </Kart>
    </ScrollView>
  );
}

const st = StyleSheet.create({
  icerik: { padding: 16, paddingBottom: 40, gap: 12, width: '100%', maxWidth: 560, alignSelf: 'center' },
  ekranBaslik: { color: '#fff', fontSize: 28, fontWeight: '900', letterSpacing: -0.6 },
  aciklama: { color: R.soluk, fontSize: 13, lineHeight: 18, marginTop: -6 },
  segment: { flexDirection: 'row', backgroundColor: 'rgba(255,255,255,0.07)', borderRadius: 14, padding: 4 },
  segmentBtn: { flex: 1, paddingVertical: 9, borderRadius: 10, alignItems: 'center' },
  segmentSecili: { backgroundColor: R.mor },
  segmentYazi: { color: R.soluk, fontWeight: '700', fontSize: 13 },
  haritaKutu: { borderRadius: 22, overflow: 'hidden', backgroundColor: 'rgba(255,255,255,0.03)', borderWidth: 1, borderColor: R.kartCizgi },
  eksen: { position: 'absolute', color: R.cokSoluk, fontSize: 11 },
  ipucu: { color: R.cokSoluk, fontSize: 12, textAlign: 'center' },
  dokunulanKart: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, borderRadius: 18, backgroundColor: 'rgba(255,255,255,0.1)', borderWidth: 1, borderColor: R.kartCizgi },
  dkKapak: { width: 54, height: 54, borderRadius: 11 },
  dkAd: { color: '#fff', fontWeight: '700', fontSize: 14.5 },
  dkSanatci: { color: R.soluk, fontSize: 12.5 },
  secBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  lejant: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  kumeNokta: { width: 10, height: 10, borderRadius: 5 },
  kumeAd: { color: '#fff', fontWeight: '700', fontSize: 13.5, width: 62 },
  kumeIlk: { color: R.soluk, fontSize: 12, flex: 1 },
  yigin: { flexDirection: 'row', height: 12, borderRadius: 6, overflow: 'hidden', backgroundColor: 'rgba(255,255,255,0.05)', gap: 1 },
});
