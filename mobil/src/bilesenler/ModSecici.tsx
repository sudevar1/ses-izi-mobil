// ModSecici.tsx: Hisset sekmesinin üstündeki renkli mod kartları.
// Her mod kendi renginde; seçili kartın altında dalga akar (yerel animasyon, telefonu yormaz).
// "Ortam" ve "Işık" tam ekran açılır (↗ işareti).

import React, { useEffect, useRef } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import Svg, { Path } from 'react-native-svg';

export type ModAnahtar = 'gor' | 'titresim' | 'dokun' | 'ritim' | 'ortam' | 'isik';
export type ModTanim = {
  anahtar: ModAnahtar; emoji: string; ad: string; alt: string;
  renk: [string, string]; tamEkran?: boolean; rozet?: string;
};

export const MODLAR: ModTanim[] = [
  { anahtar: 'gor', emoji: '🌈', ad: 'Gör', alt: 'dalga · renk · söz', renk: ['#ec4899', '#7c3aed'] },
  { anahtar: 'titresim', emoji: '📳', ad: 'Titreşim', alt: 'her çalgı ayrı', renk: ['#f97316', '#db2777'] },
  { anahtar: 'dokun', emoji: '✋', ad: 'Dokun', alt: 'parmakla oku', renk: ['#06b6d4', '#3b82f6'] },
  { anahtar: 'ritim', emoji: '🎯', ad: 'Ritim', alt: 'vuruşu yakala', renk: ['#22c55e', '#0d9488'] },
  { anahtar: 'ortam', emoji: '🎤', ad: 'Ortam', alt: 'çevreyi dinle', renk: ['#ff6a88', '#4facfe'], tamEkran: true, rozet: 'CANLI' },
  { anahtar: 'isik', emoji: '💡', ad: 'Işık', alt: 'tam ekran parla', renk: ['#facc15', '#f97316'], tamEkran: true },
];

function AkanDalga({ genislik }: { genislik: number }) {
  const x = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const d = Animated.loop(Animated.timing(x, { toValue: 1, duration: 1800, easing: Easing.linear, useNativeDriver: true }));
    d.start();
    return () => d.stop();
  }, [x]);
  // iki dalga boyu genişliğinde yol; bir dalga boyu kaydırınca kesintisiz döner
  const W = genislik, H = 16;
  let yol = '';
  for (let i = 0; i <= 2 * W; i += 4) yol += `${i === 0 ? 'M' : 'L'}${i},${(H / 2 + Math.sin((i / W) * 2 * Math.PI * 1.5) * 5).toFixed(1)}`;
  const kay = x.interpolate({ inputRange: [0, 1], outputRange: [0, -W / 1.5] });
  return (
    <View style={{ height: H, overflow: 'hidden', marginHorizontal: -10 }}>
      <Animated.View style={{ width: 2 * W, transform: [{ translateX: kay }] }}>
        <Svg width={2 * W} height={H}>
          <Path d={yol} stroke="rgba(255,255,255,0.35)" strokeWidth={6} fill="none" />
          <Path d={yol} stroke="#fff" strokeWidth={2} fill="none" />
        </Svg>
      </Animated.View>
    </View>
  );
}

export function ModSecici({ secili, sec, genislik }: { secili: ModAnahtar; sec: (m: ModAnahtar) => void; genislik: number }) {
  const kartG = (genislik - 16) / 3;
  return (
    <View style={st.izgara}>
      {MODLAR.map((m) => {
        const aktif = m.anahtar === secili;
        return (
          <Pressable key={m.anahtar} onPress={() => sec(m.anahtar)}
            style={({ pressed }) => [{ width: kartG, transform: [{ scale: pressed ? 0.95 : aktif ? 1.02 : 1 }] }]}>
            <LinearGradient colors={m.renk} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
              style={[st.kart, aktif ? st.kartAktif : st.kartPasif, aktif && { shadowColor: m.renk[0] }]}>
              <View style={st.ustSatir}>
                <Text style={st.emoji}>{m.emoji}</Text>
                {m.rozet ? <Text style={st.rozet}>{m.rozet}</Text>
                  : m.tamEkran ? <Ionicons name="expand" size={14} color="rgba(255,255,255,0.85)" /> : null}
              </View>
              <Text style={st.ad} numberOfLines={1}>{m.ad}</Text>
              <Text style={st.alt} numberOfLines={1}>{m.alt}</Text>
              {aktif ? <AkanDalga genislik={kartG} /> : <View style={{ height: 16 }} />}
            </LinearGradient>
          </Pressable>
        );
      })}
    </View>
  );
}

const st = StyleSheet.create({
  izgara: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  kart: { borderRadius: 18, paddingHorizontal: 10, paddingTop: 10, paddingBottom: 4, overflow: 'hidden', borderWidth: 2 },
  kartAktif: { borderColor: '#fff', shadowOpacity: 0.9, shadowRadius: 14, shadowOffset: { width: 0, height: 0 }, elevation: 10 },
  kartPasif: { borderColor: 'transparent', opacity: 0.72 },
  ustSatir: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  emoji: { fontSize: 26 },
  rozet: { color: '#fff', backgroundColor: 'rgba(0,0,0,0.3)', fontSize: 8.5, fontWeight: '900', letterSpacing: 0.8, paddingHorizontal: 6, paddingVertical: 2, borderRadius: 99, overflow: 'hidden' },
  ad: { color: '#fff', fontWeight: '900', fontSize: 16, marginTop: 4 },
  alt: { color: 'rgba(255,255,255,0.9)', fontSize: 11, fontWeight: '600' },
});
