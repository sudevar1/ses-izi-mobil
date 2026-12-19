// titresim.ts: "titreşim dili", yani her enstrüman katmanının telefonda nasıl hissettirileceği
//
//   🥁 Bas davul      -> uzun, güçlü "GÜM"   (vuruşun gücüyle orantılı süre)
//   👏 Trampet / zil  -> kısa, keskin "tık"
//   🎸 Bas hattı      -> vuruşlar arasında hafif, sürekli "vızz" (bas yoğunluğuyla orantılı)
//   ✋ Dokunarak oku  -> parmağın altındaki ses yoğunluğuyla orantılı titreşim
//
// Android'de iki yol birlikte kullanılır (bazı telefonlar birini engelleyebiliyor):
//   1) Vibration API: motoru istenen süre (ms) çalıştırır -> süre farkıyla şiddet hissi
//   2) Sistem dokunma titreşimi (expo-haptics): kısa, tanımlı hisler (tık / uzun basma)
// iPhone'da süre ayarlanamaz; Taptic Engine'in hafif/orta/güçlü darbeleri kullanılır.

import { Platform, Vibration } from 'react-native';
import * as Haptics from 'expo-haptics';

export type Guc = 'hafif' | 'orta' | 'guclu';
export const GUCLER: { anahtar: Guc; ad: string }[] = [
  { anahtar: 'hafif', ad: 'Hafif' },
  { anahtar: 'orta', ad: 'Orta' },
  { anahtar: 'guclu', ad: 'Güçlü' },
];
const CARPAN: Record<Guc, number> = { hafif: 0.6, orta: 1, guclu: 1.5 };

const android = Platform.OS === 'android';
const ios = Platform.OS === 'ios';

// ---- Kişisel hissetme eşiği ----
// Dokunma hassasiyeti kişiden kişiye çok değişir. Eşik testi, kişinin hissedebildiği en kısa
// titreşimi (Android: ms) ya da en hafif darbeyi (iPhone: seviye) bulur; uygulamadaki hiçbir
// titreşim bunun altına inmez. Değer telefonda saklanır.
export const ESIK_SEVIYELERI_MS = [90, 60, 40, 28, 20, 14, 10, 7, 5];
const IOS_SIRA = [Haptics.ImpactFeedbackStyle.Soft, Haptics.ImpactFeedbackStyle.Light, Haptics.ImpactFeedbackStyle.Medium,
  Haptics.ImpactFeedbackStyle.Rigid, Haptics.ImpactFeedbackStyle.Heavy];
export const IOS_ESIK_SEVIYELERI = [4, 2, 1, 0];          // Heavy, Medium, Light, Soft (IOS_SIRA indeksleri)
let enAzMs = 0;          // Android: bundan kısa titreşim gönderilmez
let enAzIos = 0;         // iPhone: bundan hafif darbe gönderilmez (IOS_SIRA indeksi)
export function esikAyarla(e: { ms?: number; ios?: number }) {
  if (e.ms !== undefined) enAzMs = e.ms;
  if (e.ios !== undefined) enAzIos = e.ios;
}
export const esikOku = () => ({ ms: enAzMs, ios: enAzIos });

const androidHaptik = (t: Haptics.AndroidHaptics) => Haptics.performAndroidHapticsAsync(t).catch(() => {});
const iosDarbe = (s: Haptics.ImpactFeedbackStyle) => {
  const i = Math.max(IOS_SIRA.indexOf(s), enAzIos);
  Haptics.impactAsync(IOS_SIRA[Math.min(i, IOS_SIRA.length - 1)]).catch(() => {});
};
/** Eşik testi için: eşik uygulanmadan, tek bir saf titreşim */
export function esikDeneme(seviye: number) {
  if (android) Vibration.vibrate(seviye);
  else if (ios) Haptics.impactAsync(IOS_SIRA[seviye]).catch(() => {});
  else if (typeof navigator !== 'undefined' && (navigator as any).vibrate) (navigator as any).vibrate(seviye);
}
function motor(ms: number) {
  ms = Math.max(ms, enAzMs * 1.15);
  try {
    if (android) Vibration.vibrate(Math.max(5, Math.round(ms)));
    else if (Platform.OS === 'web' && typeof navigator !== 'undefined' && (navigator as any).vibrate) (navigator as any).vibrate(Math.round(ms));
  } catch {}
}

/** Bas davul: güç 0..1. Dönen değer: titreşimin süresi (ms), bu sürede başka titreşim gönderilmez. */
export function kickTitret(g: number, guc: Guc) {
  const ms = (45 + 75 * g) * CARPAN[guc];
  motor(ms);
  if (android) androidHaptik(Haptics.AndroidHaptics.Long_Press);
  if (ios) iosDarbe(g > 0.5 || guc === 'guclu' ? Haptics.ImpactFeedbackStyle.Heavy : Haptics.ImpactFeedbackStyle.Medium);
  return ms;
}

/** Trampet / zil: kısa tık */
export function tizTitret(g: number, guc: Guc) {
  const ms = (10 + 12 * g) * CARPAN[guc];
  motor(ms);
  if (android) androidHaptik(Haptics.AndroidHaptics.Clock_Tick);
  if (ios) iosDarbe(guc === 'guclu' ? Haptics.ImpactFeedbackStyle.Rigid : Haptics.ImpactFeedbackStyle.Light);
  return ms;
}

/** Bas hattı: seviye 0..1, kısa nabız (sık tekrarlanınca "vızz" hissi verir) */
export function basTitret(seviye: number, guc: Guc) {
  const ms = (6 + 22 * seviye) * CARPAN[guc];
  motor(ms);
  if (android && seviye > 0.75) androidHaptik(Haptics.AndroidHaptics.Segment_Frequent_Tick);
  if (ios) iosDarbe(Haptics.ImpactFeedbackStyle.Soft);
  return ms;
}

/** Dokunarak okuma: yoğunluk 0..1 */
export function dokunmaTitret(v: number, guc: Guc) {
  if (v < 0.22) return 0;
  const g = (v - 0.22) / 0.78;
  const ms = (6 + 55 * g * g) * CARPAN[guc];
  motor(ms);
  if (android) androidHaptik(g > 0.65 ? Haptics.AndroidHaptics.Long_Press : g > 0.3 ? Haptics.AndroidHaptics.Clock_Tick : Haptics.AndroidHaptics.Segment_Tick);
  if (ios) iosDarbe(g > 0.65 ? Haptics.ImpactFeedbackStyle.Heavy : g > 0.3 ? Haptics.ImpactFeedbackStyle.Medium : Haptics.ImpactFeedbackStyle.Light);
  return ms;
}

/**
 * Titreşim rehberi: dili tanıtan kısa gösterim. Her adımda durum() ile ekrana ne hissedildiği yazılır.
 * İşitme engelli kullanıcıya desenlerin ne anlama geldiğini öğretmek için (Schmitz vd. önerisi).
 */
export function rehberOynat(guc: Guc, durum: (yazi: string | null) => void) {
  const zamanlayicilar: ReturnType<typeof setTimeout>[] = [];
  const sonra = (ms: number, f: () => void) => zamanlayicilar.push(setTimeout(f, ms));
  sonra(0, () => durum('🥁 Bas davul: GÜM  GÜM  GÜM'));
  [0, 600, 1200].forEach((ms) => sonra(ms, () => kickTitret(1, guc)));
  sonra(2100, () => durum('👏 Trampet / zil: tık tık tık tık'));
  [2100, 2350, 2600, 2850, 3100, 3350].forEach((ms) => sonra(ms, () => tizTitret(0.8, guc)));
  sonra(4000, () => durum('🎸 Bas hattı: vızzzz (sürekli, hafif)'));
  for (let ms = 4000; ms < 5600; ms += 110) sonra(ms, () => basTitret(0.8, guc));
  sonra(6100, () => durum('🎵 Hepsi birlikte: bir şarkı gibi'));
  for (let k = 0; k < 4; k++) {
    const t0 = 6100 + k * 600;
    sonra(t0, () => kickTitret(1, guc));
    sonra(t0 + 300, () => tizTitret(0.8, guc));
    [150, 450].forEach((d) => sonra(t0 + d, () => basTitret(0.6, guc)));
  }
  sonra(8800, () => durum(null));
  return () => { zamanlayicilar.forEach(clearTimeout); durum(null); };
}

export type RehberParca = 'kick' | 'tiz' | 'bas' | 'hepsi';

/**
 * Tek bir deseni tekrar tekrar çalar: kullanıcı sadece o enstrümana odaklanıp öğrenir.
 * Bitince bitti() çağrılır. Dönen fonksiyon çalmayı durdurur.
 */
export function rehberParca(parca: RehberParca, guc: Guc, bitti: () => void) {
  const z: ReturnType<typeof setTimeout>[] = [];
  const sonra = (ms: number, f: () => void) => z.push(setTimeout(f, ms));
  let sure = 0;
  if (parca === 'kick') {
    // GÜM ... GÜM ... GÜM ... GÜM  (yavaş, aralarda sessizlik: tek başına tanınsın)
    for (let i = 0; i < 5; i++) sonra(i * 700, () => kickTitret(1, guc));
    sure = 5 * 700;
  } else if (parca === 'tiz') {
    // tık tık tık tık ... (kısa ve sık)
    for (let i = 0; i < 10; i++) sonra(i * 280, () => tizTitret(0.8, guc));
    sure = 10 * 280;
  } else if (parca === 'bas') {
    // vızzzzz (2.5 sn sürekli hafif nabız)
    for (let ms = 0; ms < 2500; ms += 110) sonra(ms, () => basTitret(0.8, guc));
    sure = 2500;
  } else {
    // hepsi birlikte: 4 ölçü basit bir ritim (GÜM . tık . GÜM . tık) + arada bas
    for (let k = 0; k < 6; k++) {
      const t0 = k * 600;
      sonra(t0, () => kickTitret(1, guc));
      sonra(t0 + 300, () => tizTitret(0.8, guc));
      [150, 450].forEach((d) => sonra(t0 + d, () => basTitret(0.6, guc)));
    }
    sure = 6 * 600;
  }
  sonra(sure + 200, bitti);
  return () => z.forEach(clearTimeout);
}
