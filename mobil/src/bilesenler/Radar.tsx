// Radar.tsx: iki şarkının 8 ses özelliğini (yüzdelik sıra) karşılaştıran radar grafik

import React from 'react';
import { Text, View } from 'react-native';
import Svg, { Circle, Line, Polygon, Text as SvgText } from 'react-native-svg';
import { OZELLIKLER, kisaAd } from '../veri';
import { R } from '../tema';

type Seri = { ad: string; degerler: number[]; renk: string };

export function Radar({ seriler, boyut }: { seriler: Seri[]; boyut: number }) {
  const m = boyut / 2;
  const yaricap = m - 46;
  const n = OZELLIKLER.length;
  const aci = (i: number) => (Math.PI * 2 * i) / n - Math.PI / 2;
  const nokta = (i: number, oran: number) =>
    [m + Math.cos(aci(i)) * yaricap * oran, m + Math.sin(aci(i)) * yaricap * oran] as const;

  return (
    <View style={{ alignItems: 'center' }}>
      <Svg width={boyut} height={boyut}>
        {[0.25, 0.5, 0.75, 1].map((o) => (
          <Polygon key={o} points={OZELLIKLER.map((_, i) => nokta(i, o).join(',')).join(' ')}
            fill="none" stroke="rgba(255,255,255,0.10)" strokeWidth={1} />
        ))}
        {OZELLIKLER.map((o, i) => {
          const [x, y] = nokta(i, 1);
          const [tx, ty] = nokta(i, 1.2);
          return (
            <React.Fragment key={o}>
              <Line x1={m} y1={m} x2={x} y2={y} stroke="rgba(255,255,255,0.10)" />
              <SvgText x={tx} y={ty + 4} fontSize={10} fill={R.soluk} textAnchor="middle">{kisaAd(o)}</SvgText>
            </React.Fragment>
          );
        })}
        {seriler.map((sr, k) => (
          <React.Fragment key={k}>
            <Polygon points={sr.degerler.map((d, i) => nokta(i, d / 100).join(',')).join(' ')}
              fill={sr.renk} fillOpacity={0.22} stroke={sr.renk} strokeWidth={2} />
            {sr.degerler.map((d, i) => {
              const [x, y] = nokta(i, d / 100);
              return <Circle key={i} cx={x} cy={y} r={3} fill={sr.renk} />;
            })}
          </React.Fragment>
        ))}
      </Svg>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 14, marginTop: -6 }}>
        {seriler.map((sr) => (
          <View key={sr.ad} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, maxWidth: boyut / 2 - 10 }}>
            <View style={{ width: 10, height: 10, borderRadius: 3, backgroundColor: sr.renk }} />
            <Text style={{ color: R.soluk, fontSize: 12 }} numberOfLines={1}>{sr.ad}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}
