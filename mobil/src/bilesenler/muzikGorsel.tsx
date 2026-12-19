// muzikGorsel.tsx: Hisset kartı ve Ortamı hisset ekranının ortak görsel parçaları
// (web'deki hisset.html ile aynı renkler: bas pembe, vokal/orta sarı, tiz turkuaz)

import React, { memo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Defs, Path, RadialGradient, Stop } from 'react-native-svg';
import { LinearGradient } from 'expo-linear-gradient';

export const PEMBE = [236, 72, 153], SARI = [251, 191, 36], TURKUAZ = [34, 211, 238];
export const rgb = (c: number[]) => `rgb(${c.join(',')})`;
const rgba = (c: number[], a: number) => `rgba(${c.join(',')},${a})`;

export const Isik = memo(function Isik({ genislik: W, yukseklik: H, renk, enerji, flas }: { genislik: number; yukseklik: number; renk: number[]; enerji: number; flas: number }) {
  const r = H * (0.25 + 0.25 * enerji + 0.1 * flas);
  return (
    <Svg width={W} height={H} style={StyleSheet.absoluteFill} pointerEvents="none">
      <Defs>
        <RadialGradient id="mor" cx="50%" cy="50%" r="50%">
          <Stop offset="0" stopColor="#7c3aed" stopOpacity={0.25} />
          <Stop offset="1" stopColor="#7c3aed" stopOpacity={0} />
        </RadialGradient>
        <RadialGradient id="isik" cx="50%" cy="50%" r="50%">
          <Stop offset="0" stopColor={rgb(renk)} stopOpacity={0.35 + 0.35 * flas} />
          <Stop offset="1" stopColor={rgb(renk)} stopOpacity={0} />
        </RadialGradient>
      </Defs>
      <Circle cx={W / 2} cy={H / 2} r={W * 0.6} fill="url(#mor)" />
      <Circle cx={W / 2} cy={H * 0.45} r={r} fill="url(#isik)" />
    </Svg>
  );
});

export function Bant({ ad, renk, deger, degrade }: { ad: string; renk: number[]; deger: number; degrade: [string, string] }) {
  const y = Math.round(deger * 100);
  return (
    <View style={st.bant}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <View style={[st.daire, { backgroundColor: rgba(renk, 0.15) }]}>
          <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: rgb(renk) }} />
        </View>
        <Text style={[st.yuzde, { color: rgb(renk) }]}>%{y}</Text>
      </View>
      <Text style={st.bantAd} numberOfLines={1}>{ad}</Text>
      <View style={st.cubuk}>
        <LinearGradient colors={degrade} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ height: '100%', width: `${y}%`, borderRadius: 9 }} />
      </View>
    </View>
  );
}

function dalgaYolu(W: number, y0: number, yukseklik: number, hiz: number, faz: number) {
  let d = '';
  for (let x = 0; x <= W; x += 8) {
    const y = y0 + Math.sin((x / W) * 6 + faz * hiz) * yukseklik * Math.sin((x / W) * Math.PI);   // kenarlarda incelir
    d += `${x === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`;
  }
  return d;
}

export function Dalgalar({ genislik: W, bas, orta, tiz, faz }: { genislik: number; bas: number; orta: number; tiz: number; faz: number }) {
  const H = 110, y0 = H / 2;
  const dalgalar: [number[], number, number, number][] = [
    [PEMBE, 6 + 42 * bas, 1.0, 3],
    [SARI, 5 + 36 * orta, 1.6, 2.5],
    [TURKUAZ, 4 + 30 * tiz, 2.3, 2],
  ];
  return (
    <Svg width={W} height={H} style={{ marginHorizontal: -16 }}>
      {dalgalar.map(([renk, y, hiz, kalinlik], i) => {
        const yol = dalgaYolu(W, y0, y, hiz, faz);
        return (
          <React.Fragment key={i}>
            {/* parlama: kalın ve saydam bir kopya */}
            <Path d={yol} stroke={rgba(renk, 0.18)} strokeWidth={kalinlik * 4} fill="none" strokeLinecap="round" />
            <Path d={yol} stroke={rgba(renk, 0.9)} strokeWidth={kalinlik} fill="none" strokeLinecap="round" />
          </React.Fragment>
        );
      })}
    </Svg>
  );
}


const st = StyleSheet.create({
  bant: { flex: 1, alignItems: 'center', gap: 5, paddingHorizontal: 4 },
  daire: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  yuzde: { fontWeight: '800', fontSize: 14 },
  bantAd: { color: '#fff', fontWeight: '700', fontSize: 12.5 },
  cubuk: { alignSelf: 'stretch', height: 7, borderRadius: 9, backgroundColor: 'rgba(255,255,255,0.12)', overflow: 'hidden' },
});
