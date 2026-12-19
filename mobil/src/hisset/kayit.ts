// kayit.ts: hisset.bin'den bir şarkının katmanlı ses analizini okur.
// Bayt düzeni Python'daki hisset_analiz.py ile aynıdır (hisset_duzen.json).

import { useEffect, useState } from 'react';
import { Platform } from 'react-native';
import { Asset } from 'expo-asset';
import * as FileSystem from 'expo-file-system/legacy';
import { SIRA, Sarki } from '../veri';

const DUZEN = require('../../assets/veri/hisset_duzen.json') as {
  kayit_boyu: number; baslik: number; n_kare: number; adim: number; egriler: string[];
  spek_bant: number; spek_kare: number; kap_kick: number; kap_tiz: number; kap_vurus: number; kap_altyazi: number;
};
export const ADIM = DUZEN.adim;                 // eğrilerin zaman adımı (0.1 sn)
export const N_KARE = DUZEN.n_kare;             // 300 kare = 30 sn
export const SPEK_BANT = DUZEN.spek_bant;       // 32 frekans satırı
export const SPEK_KARE = DUZEN.spek_kare;       // 150 zaman sütunu
export const SPEK_ADIM = 30 / SPEK_KARE;        // 0.2 sn

export type Olay = { t: number; g: number };    // zaman (sn), güç (0..1)
export type Altyazi = { t: number; kod: number; param: number };
export type HissetKaydi = {
  duygu: number; ton: number; mod: number; tempo: number;
  renk: Uint8Array; guc: Uint8Array; bas: Uint8Array; melodi: Uint8Array; vurmali: Uint8Array;
  spek: Uint8Array;            // SPEK_KARE x SPEK_BANT, her biri 0..15 (kare kare)
  kick: Olay[]; tiz: Olay[]; vurus: number[]; altyazi: Altyazi[];
};

// ---- dosyaya erişim ----
let dosyaUri: Promise<string> | null = null;
let webTampon: Promise<ArrayBuffer> | null = null;

function uri(): Promise<string> {
  if (!dosyaUri) {
    dosyaUri = Asset.fromModule(require('../../assets/veri/hisset.bin'))
      .downloadAsync()
      .then((a) => a.localUri ?? a.uri)
      .catch((e) => { dosyaUri = null; throw e; });
  }
  return dosyaUri;
}

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const B64_DEGER = new Int16Array(128).fill(-1);
for (let i = 0; i < B64.length; i++) B64_DEGER[B64.charCodeAt(i)] = i;
function base64Bayt(s: string): Uint8Array {
  const temiz = s.replace(/[^A-Za-z0-9+/]/g, '');
  const cikti = new Uint8Array(Math.floor((temiz.length * 3) / 4));
  let tampon = 0, bit = 0, j = 0;
  for (let i = 0; i < temiz.length; i++) {
    tampon = (tampon << 6) | B64_DEGER[temiz.charCodeAt(i)];
    bit += 6;
    if (bit >= 8) { bit -= 8; cikti[j++] = (tampon >> bit) & 0xff; }
  }
  return cikti;
}

/** Dosyanın sadece istenen şarkıya ait parçasını okur (tüm 25 MB'ı belleğe almadan). */
async function parcaOku(sira: number): Promise<Uint8Array> {
  const bas = sira * DUZEN.kayit_boyu;
  const u = await uri();
  if (Platform.OS === 'web') {
    if (!webTampon) webTampon = fetch(u).then((r) => r.arrayBuffer());
    return new Uint8Array((await webTampon).slice(bas, bas + DUZEN.kayit_boyu));
  }
  const b64 = await FileSystem.readAsStringAsync(u, {
    encoding: FileSystem.EncodingType.Base64, position: bas, length: DUZEN.kayit_boyu,
  });
  return base64Bayt(b64);
}

// ---- kaydı çöz ----
function coz(b: Uint8Array): HissetKaydi | null {
  if (b.length < DUZEN.kayit_boyu || b[0] === 0) return null;   // analiz yok
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const [kickN, tizN, vurusN, altN] = [b[5], b[6], b[7], b[8]];
  let o = DUZEN.baslik;
  const egri: Record<string, Uint8Array> = {};
  for (const ad of DUZEN.egriler) { egri[ad] = b.slice(o, o + N_KARE); o += N_KARE; }

  // 4 bitlik spektrogram: her bayt iki hücre
  const spek = new Uint8Array(SPEK_KARE * SPEK_BANT);
  for (let i = 0; i < spek.length / 2; i++) {
    const x = b[o + i];
    spek[2 * i] = x >> 4;
    spek[2 * i + 1] = x & 15;
  }
  o += spek.length / 2;

  const olaylar = (kap: number, n: number) => {
    const sonuc: Olay[] = [];
    for (let i = 0; i < n; i++) {
      const x = v.getUint16(o + 2 * i, true);
      sonuc.push({ t: (x & 0xfff) / 100, g: (x >> 12) / 15 });
    }
    o += 2 * kap;
    return sonuc;
  };
  const kick = olaylar(DUZEN.kap_kick, kickN);
  const tiz = olaylar(DUZEN.kap_tiz, tizN);
  const vurus = olaylar(DUZEN.kap_vurus, vurusN).map((x) => x.t);
  const altyazi: Altyazi[] = [];
  for (let i = 0; i < altN; i++) {
    altyazi.push({ t: v.getUint16(o + 4 * i, true) / 100, kod: b[o + 4 * i + 2], param: b[o + 4 * i + 3] });
  }
  return {
    duygu: b[1], ton: b[2], mod: b[3], tempo: b[4],
    renk: egri.renk, guc: egri.guc, bas: egri.bas, melodi: egri.melodi, vurmali: egri.vurmali,
    spek, kick, tiz, vurus, altyazi,
  };
}

const onbellek = new Map<number, HissetKaydi | null>();

/** Seçili şarkının analizini yükler. durum: 'yukleniyor' | 'yok' | 'hazir' */
export function useHissetKaydi(sarki: Sarki, etkin = true) {
  const [sonuc, setSonuc] = useState<{ id: number; kayit: HissetKaydi | null; hata?: string } | null>(
    onbellek.has(sarki.id) ? { id: sarki.id, kayit: onbellek.get(sarki.id)! } : null,
  );
  useEffect(() => {
    if (!etkin) return;
    if (onbellek.has(sarki.id)) { setSonuc({ id: sarki.id, kayit: onbellek.get(sarki.id)! }); return; }
    let canli = true;
    const sira = SIRA.get(sarki.id);
    if (sira === undefined) { setSonuc({ id: sarki.id, kayit: null }); return; }
    parcaOku(sira)
      .then((b) => { const k = coz(b); onbellek.set(sarki.id, k); if (canli) setSonuc({ id: sarki.id, kayit: k }); })
      .catch((e) => canli && setSonuc({ id: sarki.id, kayit: null, hata: String(e?.message ?? e) }));
    return () => { canli = false; };
  }, [sarki.id, etkin]);

  if (!sonuc || sonuc.id !== sarki.id) return { durum: 'yukleniyor' as const, kayit: null };
  if (!sonuc.kayit) return { durum: 'yok' as const, kayit: null, hata: sonuc.hata };
  return { durum: 'hazir' as const, kayit: sonuc.kayit };
}

// ---- yardımcılar ----
/** 0..255 eğriden t anındaki değeri (0..1) iki kare arasında yumuşatarak verir */
export function egriDeger(e: Uint8Array, t: number) {
  const k = t / ADIM;
  const i0 = Math.max(0, Math.min(Math.floor(k), N_KARE - 1));
  const i1 = Math.min(i0 + 1, N_KARE - 1);
  const a = Math.max(0, Math.min(1, k - i0));
  return (e[i0] * (1 - a) + e[i1] * a) / 255;
}

/** Spektrogram hücresi (0..1): kare = zaman sütunu, bant = 0 bas .. 31 tiz */
export const spekDeger = (k: HissetKaydi, kare: number, bant: number) =>
  k.spek[kare * SPEK_BANT + bant] / 15;

/** Mel bandının yaklaşık merkez frekansı (Hz), 30-8000 Hz arası 32 bant */
const mel = (f: number) => 2595 * Math.log10(1 + f / 700);
const hz = (m: number) => 700 * (10 ** (m / 2595) - 1);
export function bantHz(bant: number) {
  const m0 = mel(30), m1 = mel(8000);
  return hz(m0 + ((bant + 1) * (m1 - m0)) / (SPEK_BANT + 1));
}

export const NOTA_ADLARI = ['Do', 'Do#', 'Re', 'Re#', 'Mi', 'Fa', 'Fa#', 'Sol', 'Sol#', 'La', 'La#', 'Si'];
export const DUYGULAR = [
  { ad: 'Enerjik · neşeli', emoji: '😄', renk: '#ffd166' },
  { ad: 'Güçlü · gergin', emoji: '🔥', renk: '#ff5e57' },
  { ad: 'Huzurlu · sakin', emoji: '😌', renk: '#06d6a0' },
  { ad: 'Hüzünlü · duygusal', emoji: '🥺', renk: '#4facfe' },
];

/** Altyazı olay kodlarını metne çevirir (Python'daki sırayla aynı) */
export function altyaziMetni(a: Altyazi): { emoji: string; metin: string } {
  switch (a.kod) {
    case 0: {
      const katman = [a.param & 1 ? 'davul' : '', a.param & 2 ? 'bas' : '', 'melodi'].filter(Boolean);
      return { emoji: '🎬', metin: `Şarkı başlıyor: ${katman.join(', ')}` };
    }
    case 1: return { emoji: '🥁', metin: 'Davul girdi, ritim başladı' };
    case 2: return { emoji: '🤫', metin: 'Davul çekildi' };
    case 3: return { emoji: '🎸', metin: 'Bas girdi, ses kalınlaştı' };
    case 4: return { emoji: '🪶', metin: 'Bas çekildi, ses inceldi' };
    case 5: return { emoji: '🔥', metin: 'Doruk! Şarkının en yoğun bölümü (nakarat gibi)' };
    case 6: return { emoji: '🌙', metin: 'Sakinleşti, yoğunluk düştü' };
    case 7: return { emoji: '📈', metin: 'Yükseliyor, gerilim artıyor' };
    default: return { emoji: '🎵', metin: '' };
  }
}

/** t anındaki altyazı(lar): son 4 saniyede başlamış olaylar (aynı anda olanlar birleşir) */
export function aktifAltyazi(k: HissetKaydi, t: number) {
  let son = -1;
  for (let i = 0; i < k.altyazi.length; i++) if (k.altyazi[i].t <= t) son = i;
  if (son < 0) return null;
  const bas = k.altyazi[son].t;
  if (t - bas > 5) return null;
  const grup = k.altyazi.filter((a) => a.t <= t && bas - a.t <= 1.0);
  return { olaylar: grup, yas: t - bas };
}
