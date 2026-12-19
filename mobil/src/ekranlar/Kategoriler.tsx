// Kategoriler.tsx: türlerin ses özelliklerini kutu grafiği ve ısı haritasıyla karşılaştır

import React, { memo, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Svg, { Line, Rect } from 'react-native-svg';
import { useSecim } from '../durum';
import { KATEGORILER, OZELLIKLER, OZELLIK_ADLARI, istatistik, kisaAd } from '../veri';
import { R, iraksakRenk, katRenk } from '../tema';
import { Baslik, Cip, Kart } from '../bilesenler/ortak';

const KISA: Record<string, string> = {
  tempo: 'Tempo', enerji: 'Enerji', parlaklik: 'Parlak', bant_genisligi: 'Bant',
  rolloff: 'Roll.', zcr: 'ZCR', bas_orani: 'Bas', dinamik: 'Dinam',
};

function bicim(o: string, v: number) {
  if (o === 'bas_orani') return `%${Math.round(v * 100)}`;
  if (o === 'enerji' || o === 'zcr' || o === 'dinamik') return v.toFixed(3);
  return Math.round(v).toLocaleString('tr-TR');
}

export function Kategoriler(_: { aktif?: boolean }) {
  const { width } = useWindowDimensions();
  const G = Math.min(width, 560) - 32 - 28;
  const { secili } = useSecim();
  const [oz, setOz] = useState('tempo');

  // Kategorileri medyana göre sırala (web'deki gibi)
  const sirali = useMemo(() => {
    const k = istatistik.kutu[oz];
    return [...KATEGORILER].sort((a, b) => k[a][2] - k[b][2]);
  }, [oz]);
  const [enAz, enCok] = useMemo(() => {
    const t = Object.values(istatistik.kutu[oz]).flat();
    const pay = (Math.max(...t) - Math.min(...t)) * 0.04;
    return [Math.min(...t) - pay, Math.max(...t) + pay];
  }, [oz]);
  const olcek = (v: number) => ((v - enAz) / (enCok - enAz)) * G;
  const seciliDeger = secili.f[oz];

  const hucre = (G - 92) / OZELLIKLER.length;

  return (
    <ScrollView contentContainerStyle={st.icerik} showsVerticalScrollIndicator={false}>
      <Text style={st.ekranBaslik}>Kategoriler</Text>
      <Text style={st.aciklama}>Türler sese göre nasıl ayrışıyor? Bir özellik seç.</Text>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingVertical: 4 }}>
        {OZELLIKLER.map((o) => <Cip key={o} yazi={kisaAd(o)} secili={oz === o} onPress={() => setOz(o)} />)}
      </ScrollView>

      <Kart>
        <Text style={st.kartBaslik}>{OZELLIK_ADLARI[oz]}</Text>
        <Text style={st.kartAlt}>Kutu: ortadaki %50 · çizgi: medyan · beyaz kesikli: seçili şarkı ({secili.s}, {bicim(oz, seciliDeger)})</Text>
        <View style={{ marginTop: 12, gap: 9 }}>
          {[...sirali].reverse().map((k) => {
            const [alt, q1, med, q3, ust] = istatistik.kutu[oz][k];
            const renk = katRenk(k);
            const seciliTur = k === secili.k;
            return (
              <View key={k}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 3 }}>
                  <Text style={[st.katAd, seciliTur && { color: '#fff', fontWeight: '800' }]} numberOfLines={1}>{k}</Text>
                  <Text style={st.medyan}>{bicim(oz, med)}</Text>
                </View>
                <Svg width={G} height={16}>
                  <Line x1={olcek(alt)} y1={8} x2={olcek(ust)} y2={8} stroke={renk} strokeOpacity={0.6} strokeWidth={1.5} />
                  <Line x1={olcek(alt)} y1={4} x2={olcek(alt)} y2={12} stroke={renk} strokeOpacity={0.6} />
                  <Line x1={olcek(ust)} y1={4} x2={olcek(ust)} y2={12} stroke={renk} strokeOpacity={0.6} />
                  <Rect x={olcek(q1)} y={1} width={Math.max(2, olcek(q3) - olcek(q1))} height={14} rx={4}
                    fill={renk} fillOpacity={0.45} stroke={renk} />
                  <Line x1={olcek(med)} y1={0} x2={olcek(med)} y2={16} stroke="#fff" strokeWidth={2.5} />
                  {seciliDeger >= enAz && seciliDeger <= enCok ? (
                    <Line x1={olcek(seciliDeger)} y1={0} x2={olcek(seciliDeger)} y2={16} stroke="#fff" strokeDasharray="2,2" strokeOpacity={0.7} />
                  ) : null}
                </Svg>
              </View>
            );
          })}
        </View>
      </Kart>

      <Baslik alt="Her hücre: o türün ortalamasının genel ortalamadan kaç standart sapma uzak olduğu (kırmızı = yüksek, mavi = düşük).">
        Türlerin ses parmak izi
      </Baslik>
      <Kart style={{ paddingHorizontal: 10 }}>
        <View style={{ flexDirection: 'row', marginLeft: 92, marginBottom: 4 }}>
          {OZELLIKLER.map((o) => (
            <Text key={o} style={[st.sutun, { width: hucre }]} numberOfLines={1} ellipsizeMode="clip">{KISA[o] ?? kisaAd(o)}</Text>
          ))}
        </View>
        {KATEGORILER.map((k, i) => (
          <View key={k} style={{ flexDirection: 'row', alignItems: 'center' }}>
            <View style={{ width: 92, flexDirection: 'row', alignItems: 'center', gap: 5, paddingRight: 4 }}>
              <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: katRenk(k) }} />
              <Text style={[st.satirAd, k === secili.k && { color: '#fff', fontWeight: '800' }]} numberOfLines={1}>{k}</Text>
            </View>
            {istatistik.parmak_izi[i].map((z, j) => (
              <View key={j} style={[st.hucre, { width: hucre - 2, height: 28, backgroundColor: iraksakRenk(z) }]}>
                <Text style={st.hucreYazi}>{z > 0 ? '+' : ''}{z.toFixed(1)}</Text>
              </View>
            ))}
          </View>
        ))}
        <View style={st.olcek}>
          <Text style={st.olcekYazi}>düşük</Text>
          {[-1.5, -1, -0.5, 0, 0.5, 1, 1.5].map((z) => <View key={z} style={{ flex: 1, height: 8, backgroundColor: iraksakRenk(z) }} />)}
          <Text style={st.olcekYazi}>yüksek</Text>
        </View>
      </Kart>
    </ScrollView>
  );
}

const st = StyleSheet.create({
  icerik: { padding: 16, paddingBottom: 40, gap: 12, width: '100%', maxWidth: 560, alignSelf: 'center' },
  ekranBaslik: { color: '#fff', fontSize: 28, fontWeight: '900', letterSpacing: -0.6 },
  aciklama: { color: R.soluk, fontSize: 13, marginTop: -6 },
  kartBaslik: { color: '#fff', fontSize: 16, fontWeight: '800' },
  kartAlt: { color: R.cokSoluk, fontSize: 11.5, marginTop: 4, lineHeight: 16 },
  katAd: { color: R.soluk, fontSize: 12.5, flex: 1 },
  medyan: { color: R.soluk, fontSize: 12, fontVariant: ['tabular-nums'] },
  sutun: { color: R.soluk, fontSize: 8.5, textAlign: 'center', fontWeight: '600' },
  satirAd: { color: R.soluk, fontSize: 10.5, flex: 1 },
  hucre: { margin: 1, borderRadius: 5, alignItems: 'center', justifyContent: 'center' },
  hucreYazi: { color: '#fff', fontSize: 9.5, fontWeight: '700' },
  olcek: { flexDirection: 'row', alignItems: 'center', gap: 2, marginTop: 12, paddingHorizontal: 4 },
  olcekYazi: { color: R.cokSoluk, fontSize: 10.5, marginHorizontal: 4 },
});
