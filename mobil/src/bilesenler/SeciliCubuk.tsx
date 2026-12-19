// SeciliCubuk.tsx: ekranların üstündeki "seçili şarkı" çubuğu. Dokununca arama açılır.

import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { useSecim } from '../durum';
import { R } from '../tema';
import { SarkiSecici } from './SarkiSecici';
import { OynatButonu } from './ortak';

export function SeciliCubuk({ oynat = true }: { oynat?: boolean }) {
  const { secili, sec } = useSecim();
  const [acik, setAcik] = useState(false);
  return (
    <>
      <Pressable onPress={() => setAcik(true)} style={({ pressed }) => [st.cubuk, pressed && { opacity: 0.8 }]}>
        <Image source={secili.kp} style={st.kapak} />
        <View style={{ flex: 1 }}>
          <Text style={st.ad} numberOfLines={1}>{secili.s}</Text>
          <Text style={st.sanatci} numberOfLines={1}>{secili.a}</Text>
        </View>
        {oynat ? <OynatButonu sarki={secili} boyut={36} /> : null}
        <View style={st.ara}><Ionicons name="search" size={17} color="#fff" /></View>
      </Pressable>
      <SarkiSecici acik={acik} kapat={() => setAcik(false)} secildi={sec} />
    </>
  );
}

const st = StyleSheet.create({
  cubuk: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 8, paddingRight: 10, borderRadius: 18, backgroundColor: 'rgba(255,255,255,0.08)', borderWidth: 1, borderColor: R.kartCizgi },
  kapak: { width: 42, height: 42, borderRadius: 10, backgroundColor: '#222' },
  ad: { color: R.yazi, fontWeight: '700', fontSize: 14.5 },
  sanatci: { color: R.soluk, fontSize: 12.5, marginTop: 1 },
  ara: { width: 36, height: 36, borderRadius: 18, backgroundColor: R.mor, alignItems: 'center', justifyContent: 'center' },
});
