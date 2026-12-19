// veri.ts
// Python'daki 5_mobil_veri.py'nin ürettiği JSON dosyalarını okur ve
// öneri (kosinüs benzerliği) hesabını telefonda yapar.

export type Sarki = {
  id: number;          // deezer_id
  s: string;           // şarkı adı
  a: string;           // sanatçı
  aid: string;         // artist_id
  al: string;          // albüm
  k: string;           // kategori
  kp: string;          // kapak resmi
  x: number;           // PCA 1
  y: number;           // PCA 2
  ku: number;          // K-Means kümesi
  n: string;           // baskın nota
  pop: number;         // popülerlik
  f: Record<string, number>; // 8 ana özelliğin gerçek değerleri
  p: number[];         // 8 ana özelliğin yüzdelik sırası (0-100), radar için
  v: number[];         // 33 boyutlu, standartlaştırılmış birim vektör
};

export type Istatistik = {
  kategoriler: string[];
  kutu: Record<string, Record<string, [number, number, number, number, number]>>;
  parmak_izi: number[][];
  kumeler: number[];
  capraz: number[][];
  ozet: { sarki: number; sanatci: number; kume: number; ari: number; demo?: boolean };
};

type SarkiPaketi = {
  ozellikler: string[];
  ozellik_adlari: Record<string, string>;
  sarkilar: Sarki[];
};

const paket = require('../assets/veri/sarkilar.json') as SarkiPaketi;
export const istatistik = require('../assets/veri/istatistik.json') as Istatistik;

export const SARKILAR: Sarki[] = paket.sarkilar;
// şarkının paket içindeki sırası (hisset.bin'deki kayıt sırası da aynı)
export const SIRA = new Map<number, number>(SARKILAR.map((s, i) => [s.id, i]));
export const OZELLIKLER: string[] = paket.ozellikler;
export const OZELLIK_ADLARI: Record<string, string> = paket.ozellik_adlari;
export const kisaAd = (o: string) => OZELLIK_ADLARI[o].split(' (')[0];

export type Oneri = { sarki: Sarki; benzerlik: number; yuzde: number };

/** Seçilen şarkıya en benzer n şarkı (web'deki oneriler_bul ile aynı mantık). */
export function oneriBul(
  secilen: Sarki,
  n: number,
  ayarlar: { ayniTur: boolean; farkliSanatci: boolean },
): Oneri[] {
  const sonuc: Oneri[] = [];
  for (const s of SARKILAR) {
    if (s.id === secilen.id) continue;
    if (ayarlar.ayniTur && s.k !== secilen.k) continue;
    if (ayarlar.farkliSanatci && s.aid === secilen.aid) continue;
    let d = 0;
    for (let i = 0; i < s.v.length; i++) d += s.v[i] * secilen.v[i];
    sonuc.push({ sarki: s, benzerlik: d, yuzde: Math.round(((d + 1) / 2) * 100) });
  }
  sonuc.sort((a, b) => b.benzerlik - a.benzerlik);
  return sonuc.slice(0, n);
}

/** Türkçe karakterleri sadeleştir: "Şiire Gazele" -> "siire gazele", "IŞIK" -> "isik" */
export const normalize = (t: string) =>
  t.toLocaleLowerCase('tr').replace(/ı/g, 'i').normalize('NFD').replace(/[\u0300-\u036f]/g, '');

const AD_N = SARKILAR.map((s) => normalize(s.s));
const SANATCI_N = SARKILAR.map((s) => normalize(s.a));

/**
 * Canlı arama: her harfte çağrılır. Hem şarkı adında hem sanatçı adında arar.
 * Birden fazla kelime yazılırsa (ör. "manifest snap") hepsi ad ya da sanatçıda geçmeli.
 * Sıralama: sanatçı/şarkı adı yazılanla başlıyorsa üstte, sonra kelime başı, sonra içinde geçen;
 * eşitlikte popüler olan önce.
 */
export function ara(sorgu: string, kategori: string | null = null): Sarki[] {
  const q = normalize(sorgu.trim()).replace(/\s+/g, ' ');
  const kelimeler = q ? q.split(' ') : [];
  const sonuc: { s: Sarki; puan: number }[] = [];
  for (let i = 0; i < SARKILAR.length; i++) {
    const s = SARKILAR[i];
    if (kategori && s.k !== kategori) continue;
    if (!kelimeler.length) { sonuc.push({ s, puan: 0 }); continue; }
    const ad = AD_N[i], sanatci = SANATCI_N[i];
    if (!kelimeler.every((k) => ad.includes(k) || sanatci.includes(k))) continue;
    let puan = 5;
    if (sanatci === q || ad === q) puan = 0;
    else if (sanatci.startsWith(q)) puan = 1;
    else if (ad.startsWith(q)) puan = 2;
    else if ((' ' + sanatci).includes(' ' + kelimeler[0]) || (' ' + ad).includes(' ' + kelimeler[0])) puan = 3;
    sonuc.push({ s, puan });
  }
  if (!kelimeler.length) return popullerKarisik(sonuc.map((x) => x.s));
  sonuc.sort((a, b) => a.puan - b.puan || b.s.pop - a.s.pop);
  return sonuc.map((x) => x.s);
}

// Arama boşken: önce günümüz türleri, her türden sırayla en popüler şarkılar (tek sanatçı başa yığılmasın)
const TUR_SIRASI = ['Türkçe Pop', 'Türkçe Rap / Hip-Hop', 'Alternatif / Indie', 'Türkçe Rock', 'Elektronik',
  'Arabesk / Fantezi', 'Anadolu Rock', 'Metal', 'Caz / Akustik', 'Türk Halk Müziği', 'Özgün Müzik', 'Türk Sanat Müziği'];
function popullerKarisik(liste: Sarki[]): Sarki[] {
  const gruplar = new Map<string, Sarki[]>();
  for (const s of [...liste].sort((a, b) => b.pop - a.pop)) {
    if (!gruplar.has(s.k)) gruplar.set(s.k, []);
    gruplar.get(s.k)!.push(s);
  }
  const turler = [...gruplar.keys()].sort((a, b) => {
    const ia = TUR_SIRASI.indexOf(a), ib = TUR_SIRASI.indexOf(b);
    return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
  });
  const sonuc: Sarki[] = [];
  for (let i = 0; sonuc.length < liste.length; i++) {
    for (const t of turler) { const g = gruplar.get(t)!; if (i < g.length) sonuc.push(g[i]); }
  }
  return sonuc;
}

/** Uygulama açılınca seçili gelen şarkı: Dedublüman - Fikrimin İnce Gülü (yoksa Manifest vb.) */
export function baslangicSarkisi(): Sarki {
  const ilk = SARKILAR.find((s) => normalize(s.s) === 'fikrimin ince gulu' && normalize(s.a) === 'dedubluman')
    ?? SARKILAR.filter((s) => normalize(s.s) === 'fikrimin ince gulu').sort((a, b) => b.pop - a.pop)[0];
  if (ilk) return ilk;
  const tercih = ['manifest', 'semicenk', 'mabel matiz', 'zeynep bastik', 'ezhel'];
  for (const ad of tercih) {
    const bul = SARKILAR.filter((_, i) => SANATCI_N[i] === ad).sort((a, b) => b.pop - a.pop);
    if (bul.length) return bul[0];
  }
  return popullerKarisik(SARKILAR)[0];
}

export const KATEGORILER = istatistik.kategoriler;
