// Seritler.tsx: "yaklaşan vuruşlar" şeridi.
// Vuruşlar sağdan sola akar ve soldaki çizgiye geldiği anda çalar/titrer.
// Kullanıcı vuruşu ÖNCEDEN görür, ritmi takip etmesi kolaylaşır.

import React, { memo } from 'react';
import { Text, View } from 'react-native';
import Svg, { Circle, Line, Path, Rect } from 'react-native-svg';
import { HissetKaydi, egriDeger } from './kayit';
import { R } from '../tema';

const GECMIS = 0.6, GELECEK = 3.0;   // pencere: 0.6 sn geçmiş, 3 sn gelecek
export const SERIT_RENK = { kick: '#ff6a88', tiz: '#ffd166', bas: '#a26bfa', melodi: '#7ee8fa' };

type Props = { kayit: HissetKaydi; t: number; genislik: number; katmanlar?: { kick: boolean; tiz: boolean; bas: boolean } };

export const Seritler = memo(function Seritler({ kayit, t, genislik, katmanlar }: Props) {
  const SOL = 64;                       // etiket alanı
  const W = genislik - SOL, satir = 26, H = satir * 4;
  const cizgiX = W * 0.16;
  const x = (zaman: number) => cizgiX + ((zaman - t) / GELECEK) * (W - cizgiX);
  const pencerede = (z: number) => z >= t - GECMIS && z <= t + GELECEK;

  const alan = (e: Uint8Array, y0: number) => {
    let d = `M0 ${y0 + satir - 3}`;
    for (let k = 0; k <= 40; k++) {
      const z = t - GECMIS + (k / 40) * (GECMIS + GELECEK);
      const v = z < 0 || z > 30 ? 0 : egriDeger(e, z);
      d += `L${x(z).toFixed(1)} ${(y0 + satir - 3 - v * (satir - 6)).toFixed(1)}`;
    }
    return d + `L${W} ${y0 + satir - 3}Z`;
  };

  const etiketler = [
    { ad: '🥁 Davul', renk: SERIT_RENK.kick, acik: katmanlar?.kick ?? true },
    { ad: '👏 Zil', renk: SERIT_RENK.tiz, acik: katmanlar?.tiz ?? true },
    { ad: '🎸 Bas', renk: SERIT_RENK.bas, acik: katmanlar?.bas ?? true },
    { ad: '🎤 Melodi', renk: SERIT_RENK.melodi, acik: true },
  ];

  return (
    <View style={{ flexDirection: 'row' }}>
      <View style={{ width: SOL, height: H, justifyContent: 'space-around' }}>
        {etiketler.map((e) => (
          <Text key={e.ad} style={{ color: e.acik ? e.renk : R.cokSoluk, fontSize: 11, fontWeight: '700' }} numberOfLines={1}>{e.ad}</Text>
        ))}
      </View>
      <Svg width={W} height={H}>
        {[0, 1, 2, 3].map((i) => <Rect key={i} x={0} y={i * satir + 1} width={W} height={satir - 2} rx={6} fill="rgba(255,255,255,0.04)" />)}
        {/* bas ve melodi: sürekli katmanlar alan olarak */}
        <Path d={alan(kayit.bas, satir * 2)} fill={SERIT_RENK.bas} fillOpacity={0.55} />
        <Path d={alan(kayit.melodi, satir * 3)} fill={SERIT_RENK.melodi} fillOpacity={0.45} />
        {/* bas davul: büyük noktalar */}
        {kayit.kick.filter((o) => pencerede(o.t)).map((o) => (
          <Circle key={`k${o.t}`} cx={x(o.t)} cy={satir / 2} r={4 + 6 * o.g}
            fill={SERIT_RENK.kick} fillOpacity={o.t < t ? 0.25 : 0.95} />
        ))}
        {/* trampet/zil: küçük çubuklar */}
        {kayit.tiz.filter((o) => pencerede(o.t)).map((o) => (
          <Rect key={`t${o.t}`} x={x(o.t) - 1.5} y={satir + 5 + (1 - o.g) * 6} width={3} height={satir - 10 - (1 - o.g) * 6} rx={1.5}
            fill={SERIT_RENK.tiz} fillOpacity={o.t < t ? 0.25 : 0.95} />
        ))}
        <Line x1={cizgiX} y1={0} x2={cizgiX} y2={H} stroke="#fff" strokeWidth={2} />
      </Svg>
    </View>
  );
});
