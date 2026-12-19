// zaman.ts: çalma zamanını her ekran karesinde hassas tahmin eder.
// Oynatıcının bildirdiği zaman bazı telefonlarda ~0.25 sn'de bir güncellenir;
// aradaki süreyi saatle tamamlıyoruz ki vuruşlar ve titreşimler kaymasın.

import type { AudioPlayer } from 'expo-audio';

export class ZamanTahmini {
  private ham = -1;
  private damga = 0;

  /** bu: seçili şarkı şu an oynatıcıda mı */
  oku(oynatici: AudioPlayer, bu: boolean) {
    const simdi = Date.now();
    const ham = bu ? oynatici.currentTime || 0 : 0;
    const oynuyor = bu && oynatici.playing;
    if (ham !== this.ham) { this.ham = ham; this.damga = simdi; }
    const t = oynuyor ? ham + Math.min(0.4, (simdi - this.damga) / 1000) : ham;
    return { t, oynuyor, simdi };
  }
}

/** Sıralı olay listesinde bir işaretçi: geçilen olayları bir kez döndürür, geri sarmayı algılar. */
export class OlayIsaretcisi {
  i = -1;
  private onceki = 0;
  constructor(private zamanlar: number[]) {}

  /** t'ye kadar geçilen yeni olayların indekslerini döndürür (gecikmesi azami 'tolerans' sn olanlar) */
  ilerle(t: number, tolerans = 0.3): number[] {
    if (t < this.onceki - 0.5) {                  // geri sarıldı: sessizce o noktaya getir
      this.i = -1;
      while (this.i + 1 < this.zamanlar.length && this.zamanlar[this.i + 1] <= t) this.i++;
    }
    this.onceki = t;
    const yeni: number[] = [];
    while (this.i + 1 < this.zamanlar.length && this.zamanlar[this.i + 1] <= t) {
      this.i++;
      if (t - this.zamanlar[this.i] < tolerans) yeni.push(this.i);
    }
    return yeni;
  }
}
