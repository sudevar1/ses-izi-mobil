// tema.ts: renkler ve ortak ölçüler

export const R = {
  arka1: '#0f0c29',
  arka2: '#1d1747',
  arka3: '#24243e',
  kart: 'rgba(255,255,255,0.06)',
  kartCizgi: 'rgba(255,255,255,0.12)',
  yazi: '#f4f2ff',
  soluk: 'rgba(244,242,255,0.62)',
  cokSoluk: 'rgba(244,242,255,0.38)',
  pembe: '#ff6a88',
  mor: '#a26bfa',
  mavi: '#4facfe',
  turkuaz: '#7ee8fa',
};

export const DEGRADE = [R.pembe, R.mor, R.mavi] as const;
export const ARKA_DEGRADE = [R.arka1, R.arka2, R.arka3] as const;

// 12 kategori için koyu zeminde iyi ayrışan renkler
const PALET = [
  '#ff6a88', '#4facfe', '#ffd166', '#06d6a0', '#a26bfa', '#ff9f43',
  '#7ee8fa', '#f78fb3', '#9be15d', '#e056fd', '#ff5e57', '#c8d6e5',
];
const KUME_PALET = [
  '#7ee8fa', '#ff9f43', '#a26bfa', '#06d6a0', '#ff6a88', '#ffd166',
  '#4facfe', '#e056fd', '#9be15d', '#ff5e57', '#c8d6e5', '#f78fb3',
];

import { KATEGORILER } from './veri';

export const katRenk = (k: string) => {
  const i = KATEGORILER.indexOf(k);
  return PALET[(i < 0 ? 0 : i) % PALET.length];
};
export const kumeRenk = (k: number) => KUME_PALET[k % KUME_PALET.length];

// Isı haritaları için: -1.5 (mavi) .. 0 (koyu) .. +1.5 (kırmızı)
export function iraksakRenk(z: number) {
  const t = Math.max(-1, Math.min(1, z / 1.5));
  if (t >= 0) return `rgba(255,94,87,${0.12 + 0.78 * t})`;
  return `rgba(79,172,254,${0.12 + 0.78 * -t})`;
}
