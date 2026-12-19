// Dinle.tsx: Hisset > Dinle modu
//   - Sahne: renk = frekans, daire = ses yüksekliği, büyük halka = bas davul, kıvılcım = trampet/zil
//   - Canlı müzik altyazısı ("Davul girdi", "Doruk!" ...)
//   - Yaklaşan vuruşlar şeridi
//   - Her katman kendi titreşim deseniyle (titreşim dili)

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Defs, RadialGradient, Stop } from 'react-native-svg';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useIlerleme, useOynatici } from '../durum';
import { Sarki } from '../veri';
import { R, DEGRADE } from '../tema';
import { Guc, basTitret, kickTitret, tizTitret } from '../titresim';
import { HissetKaydi, aktifAltyazi, altyaziMetni, egriDeger } from './kayit';
import { OlayIsaretcisi, ZamanTahmini } from './zaman';
import { Seritler } from './Seritler';
import { SozKarti } from './SozKarti';

export type Katmanlar = { kick: boolean; tiz: boolean; bas: boolean };

// HSL -> #rrggbb
export function hsl(h: number, s: number, l: number) {
  s /= 100; l /= 100;
  const k = (n: number) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => Math.round(255 * (l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)))));
  return `#${[f(0), f(8), f(4)].map((x) => x.toString(16).padStart(2, '0')).join('')}`;
}

type Props = {
  sarki: Sarki; kayit: HissetKaydi; genislik: number; aktif: boolean;
  titresim: boolean; guc: Guc; katmanlar: Katmanlar;
};

export function Dinle({ sarki, kayit, genislik, aktif, titresim, guc, katmanlar }: Props) {
  const G = genislik, H = G * 0.92;
  const { oynatici, calanId, caliyor, yukleniyor, cal, durdur } = useOynatici();
  const [t, setT] = useState(0);
  const ayar = useRef({ titresim, guc, katmanlar });
  ayar.current = { titresim, guc, katmanlar };
  const buSarkiCaliyor = calanId === sarki.id && caliyor;

  // Ana döngü: her karede zamanı oku, geçilen olaylar için katmanına göre titret
  useEffect(() => {
    if (!aktif) return;
    let canli = true;
    const zaman = new ZamanTahmini();
    const kickI = new OlayIsaretcisi(kayit.kick.map((o) => o.t));
    const tizI = new OlayIsaretcisi(kayit.tiz.map((o) => o.t));
    let mesgulBitis = 0, sonBas = 0, sonCizim = 0;

    const dongu = () => {
      if (!canli) return;
      const { t: z, oynuyor, simdi } = zaman.oku(oynatici, calanId === sarki.id);
      const yeniKick = kickI.ilerle(z), yeniTiz = tizI.ilerle(z);
      const a = ayar.current;
      if (oynuyor && a.titresim) {
        // öncelik: bas davul > trampet/zil > bas hattı. Bir titreşim sürerken diğeri onu kesmesin.
        if (yeniKick.length && a.katmanlar.kick) {
          const o = kayit.kick[yeniKick[yeniKick.length - 1]];
          mesgulBitis = simdi + kickTitret(o.g, a.guc);
        } else if (yeniTiz.length && a.katmanlar.tiz && simdi >= mesgulBitis) {
          const o = kayit.tiz[yeniTiz[yeniTiz.length - 1]];
          mesgulBitis = simdi + tizTitret(o.g, a.guc);
        } else if (a.katmanlar.bas && simdi >= mesgulBitis + 20 && simdi - sonBas > 150) {
          const b = egriDeger(kayit.bas, z);
          if (b > 0.45) { sonBas = simdi; mesgulBitis = simdi + basTitret((b - 0.45) / 0.55, a.guc); }
        }
      }
      if (simdi - sonCizim > 33) { sonCizim = simdi; setT(z); }
      requestAnimationFrame(dongu);
    };
    requestAnimationFrame(dongu);
    return () => { canli = false; };
  }, [aktif, kayit, oynatici, calanId, sarki.id]);

  // --- o anki görüntü değerleri ---
  const oynuyorVeyaIlerledi = buSarkiCaliyor || t > 0;
  const renk01 = egriDeger(kayit.renk, t);
  const ses = oynuyorVeyaIlerledi ? egriDeger(kayit.guc, t) : 0.25;
  const bas = oynuyorVeyaIlerledi ? egriDeger(kayit.bas, t) : 0;
  const hue = renk01 * 270;
  const sonKick = useMemo(() => kayit.kick.filter((o) => o.t <= t && t - o.t < 0.9), [kayit, t]);
  const sonTiz = useMemo(() => kayit.tiz.filter((o) => o.t <= t && t - o.t < 0.25), [kayit, t]);
  const flas = sonKick.length ? Math.max(0, 1 - (t - sonKick[sonKick.length - 1].t) / 0.25) : 0;
  const yaricap = (0.1 + 0.3 * ses + 0.06 * flas) * H;
  const altyazi = aktifAltyazi(kayit, t);

  return (
    <View style={{ gap: 12 }}>
      <View style={[st.sahne, { height: H, backgroundColor: hsl(hue, 70, 6 + 10 * flas) }]}>
        <Svg width={G} height={H}>
          <Defs>
            <RadialGradient id="isik" cx="50%" cy="50%" r="50%">
              <Stop offset="0" stopColor={hsl(hue, 100, 78)} stopOpacity={1} />
              <Stop offset="0.55" stopColor={hsl(hue, 100, 58)} stopOpacity={0.75} />
              <Stop offset="1" stopColor={hsl(hue, 100, 50)} stopOpacity={0} />
            </RadialGradient>
          </Defs>
          {/* bas hattı: dairenin etrafında kalın, yavaş dalgalanan hale */}
          {bas > 0.3 ? <Circle cx={G / 2} cy={H / 2} r={yaricap * 1.55} fill="none" stroke="#a26bfa" strokeOpacity={0.15 + 0.4 * bas} strokeWidth={6 + 18 * bas} /> : null}
          {/* bas davul: dışa yayılan büyük halkalar */}
          {sonKick.map((o) => {
            const p = (t - o.t) / 0.9;
            return <Circle key={o.t} cx={G / 2} cy={H / 2} r={yaricap * 0.7 + p * H * 0.5}
              fill="none" stroke={hsl(hue, 100, 75)} strokeOpacity={(1 - p) * 0.8 * (0.5 + o.g / 2)} strokeWidth={4 + (1 - p) * 8 * o.g} />;
          })}
          <Circle cx={G / 2} cy={H / 2} r={yaricap * 1.35} fill="url(#isik)" />
          <Circle cx={G / 2} cy={H / 2} r={yaricap * 0.35} fill={hsl(hue, 100, 88)} fillOpacity={0.9} />
          {/* trampet/zil: dairenin kenarında parlayan kıvılcımlar */}
          {sonTiz.map((o, i) => {
            const aci = ((o.t * 7.3) % 1) * Math.PI * 2;
            const p = (t - o.t) / 0.25;
            const rr = yaricap * (1.1 + 0.5 * p);
            return <Circle key={`${o.t}-${i}`} cx={G / 2 + Math.cos(aci) * rr} cy={H / 2 + Math.sin(aci) * rr}
              r={3 + 4 * o.g * (1 - p)} fill="#ffd166" fillOpacity={1 - p} />;
          })}
        </Svg>

        {/* Altyazı */}
        {altyazi ? (
          <View style={[st.altyazi, { opacity: altyazi.yas < 3.5 ? 1 : Math.max(0.2, 1 - (altyazi.yas - 3.5) / 1.5) }]}>
            {altyazi.olaylar.map((a, i) => {
              const m = altyaziMetni(a);
              return <Text key={i} style={st.altyaziYazi}>{m.emoji} {m.metin}</Text>;
            })}
          </View>
        ) : null}

        <Pressable style={st.buyukOynat} onPress={() => (buSarkiCaliyor ? durdur() : cal(sarki))}>
          {!buSarkiCaliyor ? (
            <LinearGradient colors={DEGRADE} style={st.oynatIc} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}>
              <Ionicons name={yukleniyor && calanId === sarki.id ? 'hourglass-outline' : 'play'} size={30} color="#fff" style={{ marginLeft: 4 }} />
            </LinearGradient>
          ) : null}
        </Pressable>
      </View>

      <IlerlemeCubugu goster={calanId === sarki.id} />

      <SozKarti sarki={sarki} kayit={kayit} t={t} etkin={aktif} />

      <View style={st.kart}>
        <Text style={st.kartBaslik}>Yaklaşan vuruşlar</Text>
        <Text style={st.kartAlt}>Vuruşlar sağdan gelir, beyaz çizgiye değdiği anda telefon titrer.</Text>
        <View style={{ marginTop: 10 }}>
          <Seritler kayit={kayit} t={t} genislik={G - 28} katmanlar={katmanlar} />
        </View>
      </View>

      <View style={st.kart}>
        <Text style={st.kartBaslik}>Frekans rengi</Text>
        <View style={{ marginTop: 10 }}>
          <LinearGradient
            colors={[0, 45, 90, 135, 180, 225, 270].map((h) => hsl(h, 90, 55)) as unknown as readonly [string, string, ...string[]]}
            start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={st.skala} />
          <View style={[st.isaretci, { left: `${renk01 * 100}%` }]} />
        </View>
        <View style={st.skalaYazilar}>
          <Text style={st.skalaYazi}>Bas · kalın</Text>
          <Text style={st.skalaYazi}>Tiz · ince</Text>
        </View>
      </View>
    </View>
  );
}

function IlerlemeCubugu({ goster }: { goster: boolean }) {
  const ilerleme = useIlerleme();
  return (
    <View style={st.ilerleme}>
      <View style={[st.ilerlemeDolu, { width: `${(goster ? ilerleme : 0) * 100}%` }]} />
    </View>
  );
}

const st = StyleSheet.create({
  sahne: { borderRadius: 26, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  buyukOynat: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' },
  oynatIc: { width: 76, height: 76, borderRadius: 38, alignItems: 'center', justifyContent: 'center' },
  altyazi: { position: 'absolute', bottom: 14, left: 14, right: 14, backgroundColor: 'rgba(0,0,0,0.62)', borderRadius: 14, paddingVertical: 9, paddingHorizontal: 12, gap: 2 },
  altyaziYazi: { color: '#fff', fontSize: 16, fontWeight: '800', textAlign: 'center', lineHeight: 21 },
  ilerleme: { height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.1)', overflow: 'hidden' },
  ilerlemeDolu: { height: 4, backgroundColor: R.turkuaz },
  kart: { padding: 14, borderRadius: 18, backgroundColor: R.kart, borderWidth: 1, borderColor: R.kartCizgi },
  kartBaslik: { color: '#fff', fontWeight: '800', fontSize: 15 },
  kartAlt: { color: R.soluk, fontSize: 12, marginTop: 3, lineHeight: 16 },
  skala: { height: 14, borderRadius: 7 },
  isaretci: { position: 'absolute', top: -4, width: 5, height: 22, marginLeft: -2.5, borderRadius: 3, backgroundColor: '#fff', borderWidth: 1, borderColor: '#000' },
  skalaYazilar: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 6 },
  skalaYazi: { color: R.cokSoluk, fontSize: 11.5 },
});

