// ortak.tsx: birçok ekranda kullanılan küçük bileşenler

import React from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { DEGRADE, R, katRenk } from '../tema';
import { useOynatici } from '../durum';
import { Sarki } from '../veri';

export function Kart({ children, style }: { children: React.ReactNode; style?: ViewStyle }) {
  return <View style={[s.kart, style]}>{children}</View>;
}

export function Baslik({ children, alt }: { children: React.ReactNode; alt?: string }) {
  return (
    <View style={{ marginTop: 22, marginBottom: 10 }}>
      <Text style={s.baslik}>{children}</Text>
      {alt ? <Text style={s.altBaslik}>{alt}</Text> : null}
    </View>
  );
}

export function Rozet({ kategori, kucuk }: { kategori: string; kucuk?: boolean }) {
  const renk = katRenk(kategori);
  return (
    <View style={[s.rozet, { backgroundColor: renk + '33', borderColor: renk + '88' }, kucuk && { paddingVertical: 1 }]}>
      <View style={[s.nokta, { backgroundColor: renk }]} />
      <Text style={[s.rozetYazi, kucuk && { fontSize: 10.5 }]} numberOfLines={1}>{kategori}</Text>
    </View>
  );
}

export function Cip({ yazi, secili, onPress, renk }: { yazi: string; secili: boolean; onPress: () => void; renk?: string }) {
  return (
    <Pressable onPress={onPress} style={[s.cip, secili && { backgroundColor: (renk ?? R.mor) + '55', borderColor: renk ?? R.mor }]}>
      {renk ? <View style={[s.nokta, { backgroundColor: renk }]} /> : null}
      <Text style={[s.cipYazi, secili && { color: '#fff' }]}>{yazi}</Text>
    </Pressable>
  );
}

/** Yuvarlak oynat/durdur butonu. Şarkıyı Deezer önizlemesinden çalar. */
export function OynatButonu({ sarki, boyut = 44, degrade = false }: { sarki: Sarki; boyut?: number; degrade?: boolean }) {
  const { calanId, caliyor, yukleniyor, calDurdur } = useOynatici();
  const buSarki = calanId === sarki.id;
  const ikon = buSarki && caliyor ? 'pause' : 'play';
  const ic = buSarki && yukleniyor
    ? <ActivityIndicator color="#fff" />
    : <Ionicons name={ikon} size={boyut * 0.45} color="#fff" style={ikon === 'play' ? { marginLeft: boyut * 0.06 } : null} />;
  return (
    <Pressable onPress={() => calDurdur(sarki)} hitSlop={8}
      style={({ pressed }) => [{ width: boyut, height: boyut, borderRadius: boyut / 2, overflow: 'hidden', transform: [{ scale: pressed ? 0.92 : 1 }] }]}>
      {degrade ? (
        <LinearGradient colors={DEGRADE} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={s.merkez}>{ic}</LinearGradient>
      ) : (
        <View style={[s.merkez, { backgroundColor: buSarki && caliyor ? R.pembe : 'rgba(255,255,255,0.14)' }]}>{ic}</View>
      )}
    </Pressable>
  );
}

/** Oynatıcı hata verirse kısa bir uyarı şeridi. */
export function HataSeridi() {
  const { hata } = useOynatici();
  if (!hata) return null;
  return (
    <View style={s.hata}>
      <Ionicons name="alert-circle" size={16} color="#ffd166" />
      <Text style={s.hataYazi}>{hata}</Text>
    </View>
  );
}

export const s = StyleSheet.create({
  kart: { backgroundColor: R.kart, borderColor: R.kartCizgi, borderWidth: 1, borderRadius: 20, padding: 14 },
  baslik: { color: R.yazi, fontSize: 19, fontWeight: '800', letterSpacing: -0.3 },
  altBaslik: { color: R.soluk, fontSize: 12.5, marginTop: 3, lineHeight: 17 },
  rozet: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', borderWidth: 1, borderRadius: 99, paddingHorizontal: 8, paddingVertical: 3, gap: 5, maxWidth: '100%' },
  rozetYazi: { color: R.yazi, fontSize: 11.5, fontWeight: '600' },
  nokta: { width: 7, height: 7, borderRadius: 4 },
  cip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 99, borderWidth: 1, borderColor: R.kartCizgi, backgroundColor: 'rgba(255,255,255,0.04)' },
  cipYazi: { color: R.soluk, fontSize: 12.5, fontWeight: '600' },
  merkez: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  hata: { flexDirection: 'row', gap: 8, alignItems: 'center', backgroundColor: 'rgba(255,209,102,0.12)', borderColor: 'rgba(255,209,102,0.4)', borderWidth: 1, padding: 10, borderRadius: 14, marginTop: 10 },
  hataYazi: { color: '#ffe8b0', fontSize: 12.5, flex: 1 },
});
