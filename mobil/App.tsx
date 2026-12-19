// App.tsx: uygulamanın giriş noktası. Sekmeler:
//   🎧 Keşfet · 🗺️ Harita · 📊 Kategoriler · 🌈 Hisset
//   Hisset'in içinde modlar: Gör (web'deki kart), Titreşim, Dokun, Ritim, Ortam (mikrofon), Işık

import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { DurumSaglayici, useIlerleme, useOynatici } from './src/durum';
import { ARKA_DEGRADE, R } from './src/tema';
import { Kesfet } from './src/ekranlar/Kesfet';
import { Harita } from './src/ekranlar/Harita';
import { Kategoriler } from './src/ekranlar/Kategoriler';
import { Hisset } from './src/ekranlar/Hisset';

const SEKMELER = [
  { ad: 'Keşfet', ikon: 'headset', Ekran: Kesfet },
  { ad: 'Harita', ikon: 'map', Ekran: Harita },
  { ad: 'Kategoriler', ikon: 'bar-chart', Ekran: Kategoriler },
  { ad: 'Hisset', ikon: 'color-palette', Ekran: Hisset },
] as const;

function Govde() {
  const insets = useSafeAreaInsets();
  const [aktif, setAktif] = useState(0);
  // Açılan sekmeler arka planda açık kalır: geri dönünce anında görünür, baştan kurulmaz
  const [acilmis, setAcilmis] = useState<boolean[]>([true, false, false, false]);
  return (
    <LinearGradient colors={ARKA_DEGRADE} locations={[0, 0.5, 1]} start={{ x: 0, y: 0 }} end={{ x: 0.6, y: 1 }} style={{ flex: 1 }}>
      <StatusBar style="light" />
      <View style={{ flex: 1, paddingTop: insets.top }}>
        {SEKMELER.map(({ ad, Ekran }, i) => acilmis[i] ? (
          <View key={ad} style={[{ flex: 1 }, i !== aktif && { display: 'none' }]}>
            <Ekran aktif={i === aktif} />
          </View>
        ) : null)}
      </View>
      <MiniOynatici />
      <View style={[st.sekmeCubugu, { paddingBottom: Math.max(insets.bottom, 10) }]}>
        {SEKMELER.map((sk, i) => {
          const secili = i === aktif;
          return (
            <Pressable key={sk.ad} style={st.sekme} onPress={() => { setAktif(i); setAcilmis((a) => a.map((x, j) => x || j === i)); Haptics.selectionAsync().catch(() => {}); }}>
              <View style={[st.ikonKutu, secili && st.ikonKutuSecili]}>
                <Ionicons name={(secili ? sk.ikon : `${sk.ikon}-outline`) as any} size={21} color={secili ? '#fff' : R.soluk} />
              </View>
              <Text style={[st.sekmeYazi, secili && { color: '#fff' }]}>{sk.ad}</Text>
            </Pressable>
          );
        })}
      </View>
    </LinearGradient>
  );
}

/** Çalan şarkı varsa sekme çubuğunun üstünde ince bir ilerleme çizgisi */
function MiniOynatici() {
  const { calanId } = useOynatici();
  const ilerleme = useIlerleme();
  if (calanId === null) return null;
  return (
    <View style={{ height: 2, backgroundColor: 'rgba(255,255,255,0.08)' }}>
      <View style={{ height: 2, width: `${ilerleme * 100}%`, backgroundColor: R.turkuaz }} />
    </View>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <DurumSaglayici>
        <Govde />
      </DurumSaglayici>
    </SafeAreaProvider>
  );
}

const st = StyleSheet.create({
  sekmeCubugu: { flexDirection: 'row', backgroundColor: 'rgba(12,10,32,0.96)', borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.08)', paddingTop: 8 },
  sekme: { flex: 1, alignItems: 'center', gap: 3 },
  ikonKutu: { width: 52, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  ikonKutuSecili: { backgroundColor: 'rgba(162,107,250,0.45)' },
  sekmeYazi: { color: R.soluk, fontSize: 11, fontWeight: '700' },
});
