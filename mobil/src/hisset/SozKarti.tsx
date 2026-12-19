// SozKarti.tsx: Şarkı sözleri (karaoke gibi akan). İşitme engelliler için sözler şarkının
// en önemli parçalarından biri. O an söylenen satır büyük ve vurgulu gösterilir.

import React, { memo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { R } from '../tema';
import { Sarki } from '../veri';
import { HissetKaydi } from './kayit';
import { aktifSatir, useSozler } from './sozler';

const sure = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;

export const SozKarti = memo(function SozKarti({ sarki, kayit, t, etkin }: { sarki: Sarki; kayit: HissetKaydi; t: number; etkin: boolean }) {
  const d = useSozler(sarki, kayit, etkin);
  const [hepsiSecim, setHepsi] = useState<boolean | null>(null);
  const hepsi = hepsiSecim ?? (d.durum === 'hazir' && !d.kesin);   // eşleme yoksa liste açık gelsin

  let govde: React.ReactNode;
  if (d.durum === 'yukleniyor') govde = <Text style={st.alt}>Sözler aranıyor…</Text>;
  else if (d.durum === 'hata') govde = <Text style={st.alt}>Sözlere ulaşılamadı (internet bağlantısını kontrol et).</Text>;
  else if (d.durum === 'yok') govde = <Text style={st.alt}>Bu şarkının sözleri bulunamadı (enstrümantal olabilir ya da veritabanında yok).</Text>;
  else {
    const { sozler, ofset, guven, yontem, kesin } = d;
    const yontemYazi = yontem === 'ses' ? `ses tanıma ile eşlendi · güven: ${guven}`
      : yontem === 'elle' ? 'elle ayarlandı'
      : `tahmini eşleme · güven: ${guven} · kaymışsa ◀ ▶ ya da listeden satıra dokun`;
    const satirlar = sozler.senkron;
    if (satirlar && satirlar.length) {
      const i = aktifSatir(satirlar, ofset, t);
      const onceki = i > 0 ? satirlar[i - 1].metin : '';
      const simdiki = i >= 0 ? satirlar[i].metin : '♪';
      const sonraki = i + 1 < satirlar.length ? satirlar[i + 1].metin : '';
      // satır uzun süredir bitmiş ve sıradaki uzaktaysa: müzik arası
      const ara = i >= 0 && i + 1 < satirlar.length && satirlar[i + 1].t - (ofset + t) > 4 && ofset + t - satirlar[i].t > 6;
      govde = (
        <>
          <View style={st.karaoke}>
            {kesin ? <Text style={st.soluk} numberOfLines={2}>{onceki}</Text> : null}
            {kesin ? <Text style={st.simdi} numberOfLines={3}>{ara ? '♪ ♪ ♪' : simdiki}</Text>
              : <Text style={[st.alt, { textAlign: 'center' }]}>Sözler bu şarkıda henüz eşlenmedi. Şarkıyı çal, "Tüm sözleri göster" listesinde o an söylenen satıra bir kez dokun; telefon hatırlar.</Text>}
            {kesin ? <Text style={st.soluk} numberOfLines={2}>{sonraki}</Text> : null}
          </View>
          <View style={st.ayar}>
            <Pressable onPress={() => d.ofsetDegistir(-1)} style={st.kucukBtn}><Text style={st.kucukYazi}>◀ 1 sn</Text></Pressable>
            <View style={{ flex: 1, alignItems: 'center' }}>
              <Text style={st.alt}>Önizleme şarkının {sure(ofset)}'inden başlıyor</Text>
              <Text style={[st.alt, { fontSize: 11, textAlign: 'center' }]}>{yontemYazi}</Text>
            </View>
            <Pressable onPress={() => d.ofsetDegistir(1)} style={st.kucukBtn}><Text style={st.kucukYazi}>1 sn ▶</Text></Pressable>
          </View>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <Pressable onPress={() => setHepsi(!hepsi)}><Text style={st.bag}>{hepsi ? 'Tüm sözleri gizle' : 'Tüm sözleri göster'}</Text></Pressable>
            <Pressable onPress={d.sifirla}><Text style={st.bag}>Eşlemeyi sıfırla</Text></Pressable>
          </View>
          {hepsi ? (
            <View style={st.liste}>
              <Text style={[st.alt, { fontSize: 11 }]}>Sözler kaymışsa: şu an söylenen satıra dokun, eşleme oraya ayarlanır.</Text>
              {satirlar.map((s, k) => {
                const onizlemede = s.t >= ofset && s.t < ofset + 30;
                return (
                  <Text key={k} onPress={() => d.ofsetAyarla(s.t - t)}
                    style={[st.listeSatir, onizlemede && { color: '#fff' }, k === i && st.listeAktif]}>
                    <Text style={st.listeZaman}>{sure(s.t)}  </Text>{s.metin}
                  </Text>
                );
              })}
            </View>
          ) : null}
        </>
      );
    } else {
      govde = (
        <>
          <Text style={st.alt}>Bu şarkı için zamanlamalı söz yok; sözlerin tamamı aşağıda.</Text>
          <Pressable onPress={() => setHepsi(!hepsi)}><Text style={st.bag}>{hepsi ? 'Sözleri gizle' : 'Sözleri göster'}</Text></Pressable>
          {hepsi ? <Text style={st.duz}>{sozler.duz}</Text> : null}
        </>
      );
    }
  }

  return (
    <View style={st.kart}>
      <Text style={st.baslik}>🎤 Şarkı sözleri</Text>
      {govde}
      <Text style={st.kaynak}>Kaynak: LRCLIB (açık, topluluk tarafından oluşturulan söz veritabanı). Eşleme tahminidir; kaymışsa ◀ ▶ ile düzelt.</Text>
    </View>
  );
});

const st = StyleSheet.create({
  kart: { padding: 14, borderRadius: 18, backgroundColor: R.kart, borderWidth: 1, borderColor: R.kartCizgi, gap: 8 },
  baslik: { color: '#fff', fontWeight: '800', fontSize: 15 },
  alt: { color: R.soluk, fontSize: 12.5, lineHeight: 17, textAlign: 'center' },
  karaoke: { alignItems: 'center', gap: 6, paddingVertical: 8, minHeight: 130, justifyContent: 'center' },
  soluk: { color: R.cokSoluk, fontSize: 14, textAlign: 'center' },
  simdi: { color: '#fff', fontSize: 22, fontWeight: '900', textAlign: 'center', lineHeight: 29 },
  ayar: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  kucukBtn: { paddingHorizontal: 10, paddingVertical: 7, borderRadius: 10, backgroundColor: 'rgba(255,255,255,0.1)' },
  kucukYazi: { color: '#fff', fontWeight: '700', fontSize: 12.5 },
  bag: { color: R.turkuaz, fontWeight: '700', fontSize: 13 },
  liste: { gap: 4, marginTop: 4 },
  listeSatir: { color: R.cokSoluk, fontSize: 13.5, lineHeight: 19 },
  listeAktif: { color: '#ffd166', fontWeight: '800' },
  listeZaman: { color: R.cokSoluk, fontSize: 11 },
  duz: { color: R.yazi, fontSize: 14, lineHeight: 21 },
  kaynak: { color: R.cokSoluk, fontSize: 10.5, lineHeight: 14, marginTop: 4 },
});
