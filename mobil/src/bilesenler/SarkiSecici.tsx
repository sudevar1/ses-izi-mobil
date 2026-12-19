// SarkiSecici.tsx: tam ekran arama penceresi. Her harfte şarkı adı ve sanatçıya göre canlı arar.

import React, { memo, useCallback, useDeferredValue, useEffect, useMemo, useState } from 'react';
import { FlatList, Keyboard, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { KATEGORILER, Sarki, ara, normalize } from '../veri';
import { R, katRenk } from '../tema';
import { Cip, Rozet } from './ortak';

/** Metnin içinde aranan kelimeleri renkli gösterir */
export const Vurgulu = memo(function Vurgulu({ metin, sorgu, style, vurguRenk = R.turkuaz }: { metin: string; sorgu: string; style: any; vurguRenk?: string }) {
  const kelimeler = normalize(sorgu.trim()).split(/\s+/).filter(Boolean);
  if (!kelimeler.length) return <Text style={style} numberOfLines={1}>{metin}</Text>;
  const n = normalize(metin);
  const isaret = new Array(metin.length).fill(false);
  for (const k of kelimeler) {
    let i = n.indexOf(k);
    while (i >= 0) { for (let j = i; j < i + k.length && j < isaret.length; j++) isaret[j] = true; i = n.indexOf(k, i + 1); }
  }
  const parcalar: { t: string; v: boolean }[] = [];
  for (let i = 0; i < metin.length; i++) {
    const son = parcalar[parcalar.length - 1];
    if (son && son.v === isaret[i]) son.t += metin[i];
    else parcalar.push({ t: metin[i], v: isaret[i] });
  }
  return (
    <Text style={style} numberOfLines={1}>
      {parcalar.map((p, i) => p.v ? <Text key={i} style={{ color: vurguRenk, fontWeight: '800' }}>{p.t}</Text> : p.t)}
    </Text>
  );
});

export function SarkiSecici({ acik, kapat, secildi, ilkSorgu = '' }:
  { acik: boolean; kapat: () => void; secildi: (s: Sarki) => void; ilkSorgu?: string }) {
  const ust = useSafeAreaInsets().top;
  const [arama, setArama] = useState(ilkSorgu);
  const [kat, setKat] = useState<string | null>(null);

  useEffect(() => { if (acik) setArama(ilkSorgu); }, [acik, ilkSorgu]);

  // yazı ve kategori anında değişir, liste bir an sonra: klavye ve düğmeler takılmaz
  const ertelenmisArama = useDeferredValue(arama);
  const ertelenmisKat = useDeferredValue(kat);
  const liste = useMemo(() => (acik ? ara(ertelenmisArama, ertelenmisKat) : []), [acik, ertelenmisArama, ertelenmisKat]);
  const sec = useCallback((s: Sarki) => { secildi(s); kapat(); }, [secildi, kapat]);

  return (
    <Modal visible={acik} animationType="slide" onRequestClose={kapat} presentationStyle="fullScreen">
      <View style={[st.kap, { paddingTop: ust + 8 }]}>
        <View style={st.ustSatir}>
          <View style={st.aramaKutu}>
            <Ionicons name="search" size={18} color={R.soluk} />
            <TextInput value={arama} onChangeText={setArama} placeholder="Şarkı veya sanatçı yaz…"
              placeholderTextColor={R.cokSoluk} style={st.girdi} autoFocus autoCorrect={false}
              autoCapitalize="none" spellCheck={false} returnKeyType="search" onSubmitEditing={() => Keyboard.dismiss()} />
            {arama ? <Ionicons name="close-circle" size={18} color={R.soluk} onPress={() => setArama('')} /> : null}
          </View>
          <Pressable onPress={kapat} hitSlop={10}><Text style={st.vazgec}>Kapat</Text></Pressable>
        </View>

        <View style={{ height: 54 }}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ gap: 8, paddingHorizontal: 16, paddingVertical: 10 }}>
            <Cip yazi="Hepsi" secili={kat === null} onPress={() => setKat(null)} />
            {KATEGORILER.map((k) => (
              <Cip key={k} yazi={k} renk={katRenk(k)} secili={kat === k} onPress={() => setKat(kat === k ? null : k)} />
            ))}
          </ScrollView>
        </View>
        <Text style={st.sayi}>{arama.trim() ? `${liste.length} sonuç` : 'Popüler şarkılar'}</Text>

        <FlatList
          data={liste}
          keyExtractor={(s) => String(s.id)}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          initialNumToRender={12}
          maxToRenderPerBatch={10}
          windowSize={7}
          removeClippedSubviews
          getItemLayout={(_, i) => ({ length: SATIR, offset: SATIR * i, index: i })}
          contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 40 }}
          renderItem={({ item }) => <SonucSatiri sarki={item} sorgu={ertelenmisArama} onPress={sec} />}
          ListEmptyComponent={<Text style={[st.sayi, { textAlign: 'center', marginTop: 40 }]}>"{arama}" için sonuç yok</Text>}
        />
      </View>
    </Modal>
  );
}

const SATIR = 64; // her satırın yüksekliği (liste kaydırırken hesap yapılmasın diye sabit)

export const SonucSatiri = memo(function SonucSatiri({ sarki, sorgu, onPress }: { sarki: Sarki; sorgu: string; onPress: (s: Sarki) => void }) {
  return (
    <Pressable onPress={() => onPress(sarki)} style={({ pressed }) => [st.satir, pressed && { backgroundColor: 'rgba(255,255,255,0.07)' }]}>
      <Image source={sarki.kp} style={st.kapak} recyclingKey={String(sarki.id)} cachePolicy="memory-disk" />
      <View style={{ flex: 1, gap: 3 }}>
        <Vurgulu metin={sarki.s} sorgu={sorgu} style={st.ad} />
        <Vurgulu metin={sarki.a} sorgu={sorgu} style={st.sanatci} />
      </View>
      <View style={{ maxWidth: '38%' }}><Rozet kategori={sarki.k} kucuk /></View>
    </Pressable>
  );
});

const st = StyleSheet.create({
  kap: { flex: 1, backgroundColor: R.arka1 },
  ustSatir: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16 },
  aramaKutu: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: 'rgba(255,255,255,0.08)', borderRadius: 14, paddingHorizontal: 12, height: 44 },
  girdi: { flex: 1, color: R.yazi, fontSize: 16, ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as any) : null) },
  vazgec: { color: R.turkuaz, fontSize: 15, fontWeight: '600' },
  sayi: { color: R.cokSoluk, fontSize: 12, paddingHorizontal: 16, marginBottom: 4 },
  satir: { height: SATIR, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 6, borderRadius: 12 },
  kapak: { width: 48, height: 48, borderRadius: 10, backgroundColor: '#222' },
  ad: { color: R.yazi, fontSize: 15, fontWeight: '600' },
  sanatci: { color: R.soluk, fontSize: 13 },
});
