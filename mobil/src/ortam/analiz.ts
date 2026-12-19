// analiz.ts: Ortamdaki sesi (mikrofon) anlık çözümler. Hiçbir şey kaydedilmez; her parça işlenip atılır.
//
//   1) Ses ~20 ms'lik kareler halinde Fourier dönüşümüyle (FFT) frekanslara ayrılır
//   2) Bas (40-250 Hz), Vokal/Orta (250-4000 Hz), Tiz (4000 Hz +) bantlarının gücü hesaplanır
//      -> Hisset kartındaki aynı göstergeler ve dalgalar
//   3) Vuruş: bas bandında enerjinin aniden artması (spektral akı, "spectral flux").
//      Eşik son 1 saniyenin ortalaması + standart sapmasına göre kendini ayarlar (gürültülü ortamda da çalışsın).
//   4) Tempo: vuruşlar arasındaki sürelerin histogramı (70-160 BPM aralığına katlanır)
//   5) Müzik başladı / sustu / yükseliyor / ritim yakalandı / çok gürültülü gibi altyazılar
//
// Kaynak: Bello vd. (2005) "A Tutorial on Onset Detection in Music Signals" (spektral akı + uyarlanabilir eşik).

export type OlayTuru = 'basladi' | 'sustu' | 'ritim' | 'yukseliyor' | 'azaliyor' | 'gurultu';
export type Olay = { tur: OlayTuru; zaman: number; emoji: string; metin: string };

// ---- küçük, hızlı FFT (radix-2, yerinde) ----
class FFT {
  private cos: Float32Array; private sin: Float32Array; private ters: Uint32Array;
  constructor(public n: number) {
    this.cos = new Float32Array(n / 2); this.sin = new Float32Array(n / 2);
    for (let i = 0; i < n / 2; i++) { this.cos[i] = Math.cos((2 * Math.PI * i) / n); this.sin[i] = -Math.sin((2 * Math.PI * i) / n); }
    const bit = Math.log2(n);
    this.ters = new Uint32Array(n);
    for (let i = 0; i < n; i++) { let r = 0; for (let b = 0; b < bit; b++) r |= ((i >> b) & 1) << (bit - 1 - b); this.ters[i] = r; }
  }
  /** re, im yerinde dönüştürülür */
  calis(re: Float32Array, im: Float32Array) {
    const n = this.n;
    for (let i = 0; i < n; i++) { const j = this.ters[i]; if (j > i) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
    for (let boy = 2; boy <= n; boy <<= 1) {
      const yari = boy >> 1, adim = n / boy;
      for (let i = 0; i < n; i += boy) {
        for (let j = 0; j < yari; j++) {
          const c = this.cos[j * adim], s = this.sin[j * adim];
          const a = i + j, b = a + yari;
          const tr = re[b] * c - im[b] * s, ti = re[b] * s + im[b] * c;
          re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti;
        }
      }
    }
  }
}

const sinirla = (x: number) => Math.max(0, Math.min(1, x));

export class OrtamAnalizci {
  // ekrana verilen değerler (0..1)
  bas = 0; orta = 0; tiz = 0; enerji = 0;
  db = -100;                 // toplam ses seviyesi (dBFS, telefona göre; kalibre değil)
  tempo: number | null = null;
  muzik = false;
  sonVurus = 0;              // ms (Date.now)
  vurusGucu = 0;

  /** vuruşta çağrılır (güç 0..1) */
  onVurus: (g: number) => void = () => {};
  /** altyazı olayında çağrılır */
  onOlay: (o: Olay) => void = () => {};

  private sr = 0; private n = 0; private fft: FFT | null = null; private pencere = new Float32Array(0);
  private tampon = new Float32Array(0); private dolu = 0;
  private re = new Float32Array(0); private im = new Float32Array(0);
  private oncekiLog = new Float32Array(0);
  private tepe = { bas: -200, orta: -200, tiz: -200 };
  private bantZemin = { bas: Infinity, orta: Infinity, tiz: Infinity };   // her bandın kendi gürültü tabanı
  private zemin = Infinity;                // ortam gürültü tabanı (dB), ilk karede belirlenir
  private akiGecmis: number[] = [];
  private aki1 = 0; private aki2 = 0;      // önceki iki karenin akısı (tepe bulmak için)
  private vuruslar: number[] = [];
  private yuksekSure = 0; private sessizSure = 0; private gurultuSure = 0;
  private dbGecmis: { t: number; db: number }[] = [];
  private sonOlay: Record<string, number> = {};
  private sonTempoBildirim: number | null = null;

  private kur(sr: number) {
    this.sr = sr;
    this.n = sr > 30000 ? 2048 : 1024;                 // ~40-45 ms pencere, yarı örtüşmeli
    this.fft = new FFT(this.n);
    this.pencere = new Float32Array(this.n);
    for (let i = 0; i < this.n; i++) this.pencere[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (this.n - 1));   // Hann
    this.tampon = new Float32Array(this.n); this.dolu = 0;
    this.re = new Float32Array(this.n); this.im = new Float32Array(this.n);
    this.oncekiLog = new Float32Array(this.n / 2);
  }

  /** Mikrofondan gelen ham ses (tek kanal, -1..1) */
  pcm(veri: Float32Array, sr: number) {
    if (sr !== this.sr || !this.fft) this.kur(sr);
    const n = this.n, hop = n / 2;
    let i = 0;
    while (i < veri.length) {
      const al = Math.min(n - this.dolu, veri.length - i);
      this.tampon.set(veri.subarray(i, i + al), this.dolu);
      this.dolu += al; i += al;
      if (this.dolu === n) {
        this.kare(Date.now() - ((veri.length - i) / sr) * 1000);
        this.tampon.copyWithin(0, hop); this.dolu = n - hop;
      }
    }
  }

  private kare(simdi: number) {
    const n = this.n, re = this.re, im = this.im;
    let kare = 0;
    for (let i = 0; i < n; i++) { const x = this.tampon[i]; kare += x * x; re[i] = x * this.pencere[i]; im[i] = 0; }
    const db = 10 * Math.log10(kare / n + 1e-12);
    this.fft!.calis(re, im);

    const hzBin = this.sr / n;
    const b = (hz: number) => Math.max(1, Math.min(n / 2 - 1, Math.round(hz / hzBin)));
    const [b40, b250, b4k, b11k] = [b(40), b(250), b(4000), b(Math.min(11000, this.sr / 2 - 100))];
    let pBas = 0, pOrta = 0, pTiz = 0, akiBas = 0, akiTum = 0;
    for (let k = 1; k < n / 2; k++) {
      const g = re[k] * re[k] + im[k] * im[k];
      if (k >= b40 && k < b250) pBas += g; else if (k >= b250 && k < b4k) pOrta += g; else if (k >= b4k && k < b11k) pTiz += g;
      const lg = Math.log10(1 + 1000 * g);
      const fark = lg - this.oncekiLog[k];
      if (fark > 0) { if (k >= b40 && k < b250) akiBas += fark; if (k < b11k) akiTum += fark; }
      this.oncekiLog[k] = lg;
    }

    // ---- bantlar: her bant kendi gürültü tabanı ile son zamanlardaki tepesi arasında 0..1 ----
    // (taban yavaşça yükselir ~0.15 dB/sn, sessizlikte hemen iner; tepe yavaşça düşer)
    const bantDeger = (p: number, ad: 'bas' | 'orta' | 'tiz') => {
      const d = 10 * Math.log10(p + 1e-12);
      this.bantZemin[ad] = d < this.bantZemin[ad] ? d : this.bantZemin[ad] + 0.003;
      this.tepe[ad] = Math.max(d, this.tepe[ad] - 0.04);
      const aralik = Math.max(this.tepe[ad] - this.bantZemin[ad], 15);
      return sinirla((d - this.bantZemin[ad] - 3) / (aralik - 3));
    };
    const yumusak = (eski: number, yeni: number) => eski + (yeni - eski) * 0.35;
    this.zemin = db < this.zemin ? db : this.zemin + 0.003;
    const [vb, vo, vt] = [bantDeger(pBas, 'bas'), bantDeger(pOrta, 'orta'), bantDeger(pTiz, 'tiz')];
    const kapi = sinirla((Math.max(vb, vo, vt) - 0.15) / 0.3);   // en güçlü bant tabanın belirgin üstünde mi
    this.bas = yumusak(this.bas, vb);
    this.orta = yumusak(this.orta, vo);
    this.tiz = yumusak(this.tiz, vt);
    this.enerji = yumusak(this.enerji, (vb + vo + vt) / 3);
    this.db = db;

    // ---- vuruş: akının yerel tepesi, uyarlanabilir eşiğin üstündeyse ----
    const aki = akiBas + 0.25 * akiTum;
    const g = this.akiGecmis;
    g.push(aki); if (g.length > 48) g.shift();               // ~1 sn
    let ort = 0; for (const x of g) ort += x; ort /= g.length;
    let sd = 0; for (const x of g) sd += (x - ort) ** 2; sd = Math.sqrt(sd / g.length);
    const esik = ort + 1.4 * sd + 0.5;
    const aday = this.aki1;
    if (g.length > 10 && aday > esik && aday >= this.aki2 && aday > aki && kapi > 0.3 && simdi - this.sonVurus > 260) {
      this.sonVurus = simdi;
      this.vurusGucu = sinirla((aday - esik) / (2 * sd + 1) + 0.3) * (0.4 + 0.6 * this.bas);
      this.vuruslar.push(simdi);
      this.onVurus(this.vurusGucu);
    }
    this.aki2 = this.aki1; this.aki1 = aki;
    while (this.vuruslar.length && simdi - this.vuruslar[0] > 10000) this.vuruslar.shift();

    this.durumGuncelle(simdi, db, kapi);
  }

  private tempoBul(): number | null {
    const v = this.vuruslar;
    if (v.length < 6) return null;
    const kutu = new Float32Array(46);                       // 70..160 BPM, 2'lik
    let toplam = 0;
    for (let i = 1; i < v.length; i++) {
      for (let j = i - 1; j >= Math.max(0, i - 3); j--) {
        const ara = (v[i] - v[j]) / 1000;
        if (ara < 0.25 || ara > 1.6) continue;
        let bpm = 60 / ara;
        while (bpm < 70) bpm *= 2;
        while (bpm >= 160) bpm /= 2;
        const k = Math.floor((bpm - 70) / 2), a = j === i - 1 ? 1 : 0.5;
        kutu[k] += a; if (k > 0) kutu[k - 1] += a * 0.5; if (k < 45) kutu[k + 1] += a * 0.5;
        toplam += a;
      }
    }
    let en = 0; for (let k = 1; k < 46; k++) if (kutu[k] > kutu[en]) en = k;
    if (kutu[en] < 4 || kutu[en] / (toplam + 1e-9) < 0.3) return null;
    return Math.round(70 + en * 2 + 1);
  }

  private olay(tur: OlayTuru, emoji: string, metin: string, simdi: number, bekle = 6000) {
    if (simdi - (this.sonOlay[tur] ?? 0) < bekle) return;
    this.sonOlay[tur] = simdi;
    this.onOlay({ tur, zaman: simdi, emoji, metin });
  }

  private sonDurum = 0;
  private durumGuncelle(simdi: number, db: number, kapi: number) {
    const dt = this.sonDurum ? Math.min(200, simdi - this.sonDurum) : 0;
    this.sonDurum = simdi;
    const yuksek = kapi > 0.5;
    if (yuksek) { this.yuksekSure += dt; this.sessizSure = 0; } else { this.sessizSure += dt; this.yuksekSure = Math.max(0, this.yuksekSure - dt); }

    // müzik: 2 sn boyunca ses + birkaç vuruş ya da 4 sn kesintisiz ses
    const sonVuruslar = this.vuruslar.filter((t) => simdi - t < 4000).length;
    if (!this.muzik && ((this.yuksekSure > 2000 && sonVuruslar >= 3) || this.yuksekSure > 4000)) {
      this.muzik = true;
      this.olay('basladi', '🎵', 'Müzik başladı', simdi, 3000);
    } else if (this.muzik && this.sessizSure > 2500) {
      this.muzik = false; this.tempo = null; this.sonTempoBildirim = null;
      this.yuksekSure = 0; this.vuruslar = [];
      this.olay('sustu', '🤫', 'Müzik sustu', simdi, 3000);
    }

    if (this.muzik) {
      const t = this.tempoBul();
      this.tempo = t;
      if (t && (!this.sonTempoBildirim || Math.abs(t - this.sonTempoBildirim) / this.sonTempoBildirim > 0.12)) {
        const hiz = t < 90 ? 'yavaş' : t < 120 ? 'orta hızda' : 'hızlı';
        const metin = this.sonTempoBildirim
          ? `Ritim ${t > this.sonTempoBildirim ? 'hızlandı' : 'yavaşladı'}: ~${t} BPM`
          : `Ritim yakalandı: ~${t} BPM (${hiz})`;
        this.sonTempoBildirim = t;
        this.olay('ritim', '🥁', metin, simdi, 5000);
      }
    }

    // yükseliyor / azalıyor: son 2 sn ile ondan önceki 4 sn'nin ortalama seviyesi
    this.dbGecmis.push({ t: simdi, db });
    while (this.dbGecmis.length && simdi - this.dbGecmis[0].t > 6000) this.dbGecmis.shift();
    if (this.muzik && this.dbGecmis.length > 100) {
      let a = 0, na = 0, b = 0, nb = 0;
      for (const x of this.dbGecmis) { if (simdi - x.t < 2000) { a += x.db; na++; } else { b += x.db; nb++; } }
      if (na && nb) {
        const fark = a / na - b / nb;
        if (fark > 6) this.olay('yukseliyor', '📈', 'Ses yükseliyor, müzik coşuyor', simdi, 8000);
        else if (fark < -6) this.olay('azaliyor', '📉', 'Ses azalıyor, sakinleşiyor', simdi, 8000);
      }
    }

    // telefon mikrofonu doymaya yakın: çok gürültülü ortam
    if (db > -8) this.gurultuSure += dt; else this.gurultuSure = 0;
    if (this.gurultuSure > 1500) this.olay('gurultu', '🔊', 'Ortam çok gürültülü (işitme cihazı kullanıyorsan dikkat)', simdi, 20000);
  }
}
