# hisset_analiz.py
# "Hisset" (işitme engelliler modu) için bir şarkıyı katmanlarına ayırıp
# telefonda titreşim, görsel ve altyazıya dönüştürülecek verileri çıkarır.
#
# Yöntem (rapor için özet):
#   1) HPSS (Harmonic-Percussive Source Separation): spektrum, zamanda yatay
#      çizgiler (sürekli notalar = harmonik) ve frekansta dikey çizgiler
#      (ani vuruşlar = perküsif) olarak iki katmana ayrılır.
#   2) Perküsif katmanın 40-150 Hz bandındaki ani artışlar  -> bas davul ("güm")
#      Perküsif katmanın 2-10 kHz bandındaki ani artışlar   -> trampet/zil ("tık")
#      Harmonik katmanın 40-250 Hz enerjisi                  -> bas gitar / bas hattı
#      Harmonik katmanın 300-3000 Hz enerjisi                -> melodi / vokal
#   3) 32 bantlı mel spektrogram -> "Dokunarak oku" ekranı
#   4) Krumhansl-Schmuckler ton profilleri -> ton ve majorsa/minör
#   5) Katmanların zaman içindeki değişimi -> otomatik "müzik altyazısı"
#
# Çıktı: her şarkı için sabit uzunlukta bir bayt kaydı (KAYIT_BOYU).
# Uygulama bu kayıtları tek bir .bin dosyasından okur.

import struct

import numpy as np

SR = 22050
HOP = 512                 # ~23 ms: vuruş zamanları için hassas çözünürlük
N_KARE = 300              # 30 sn / 0.1 sn
ADIM = 0.1                # eğrilerin zaman adımı (sn)
SPEK_BANT = 32            # dokunma ekranındaki frekans satırı sayısı
SPEK_KARE = 150           # dokunma ekranındaki zaman sütunu sayısı (0.2 sn)
KAP_KICK, KAP_TIZ, KAP_VURUS, KAP_ALTYAZI = 128, 160, 128, 16

# Kaydın bayt düzeni (uygulama aynı düzeni okur)
BASLIK = 16
EGRI_ADLARI = ["renk", "guc", "bas", "melodi", "vurmali"]
EGRI_BOYU = len(EGRI_ADLARI) * N_KARE                 # 1500
SPEK_BOYU = SPEK_BANT * SPEK_KARE // 2                 # 2400 (4 bit / hücre)
KAYIT_BOYU = BASLIK + EGRI_BOYU + SPEK_BOYU + 2 * (KAP_KICK + KAP_TIZ + KAP_VURUS) + 4 * KAP_ALTYAZI

# Altyazı olay kodları (uygulamada metne çevrilir)
ACILIS, DAVUL_GIRDI, DAVUL_CEKILDI, BAS_GIRDI, BAS_CEKILDI, DORUK, SAKIN, YUKSELIS = range(8)

DUZEN = {
    "kayit_boyu": KAYIT_BOYU, "baslik": BASLIK, "n_kare": N_KARE, "adim": ADIM,
    "egriler": EGRI_ADLARI, "spek_bant": SPEK_BANT, "spek_kare": SPEK_KARE,
    "kap_kick": KAP_KICK, "kap_tiz": KAP_TIZ, "kap_vurus": KAP_VURUS, "kap_altyazi": KAP_ALTYAZI,
}

# Krumhansl-Kessler ton profilleri (Do'dan başlayarak)
MAJOR = np.array([6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88])
MINOR = np.array([6.33, 2.68, 3.52, 5.38, 2.60, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17])


def _bant_enerji(S2, frekans, alt, ust):
    m = (frekans >= alt) & (frekans < ust)
    return S2[m].sum(axis=0)


def _olaylar(p_enerji, h_enerji, sr, en_az_aralik, min_seviye, min_baskin):
    """Bir banttaki gerçek vuruşları bulur. (zaman_sn, güç 0..1) döner.
    Bir anın vuruş sayılması için üç koşul:
      - perküsif enerji ani yükselmeli (log farkı tepe yapmalı)
      - o anda perküsif enerji, bandın şarkı boyunca ulaştığı toplam seviyeye göre yeterince güçlü olmalı
        (davulsuz bir şarkıda nota başlangıçları vuruş sanılmasın)
      - perküsif katmanın o banttaki payı belli bir oranın üstünde olmalı"""
    from scipy.signal import find_peaks
    log_e = np.log1p(p_enerji / (np.median(p_enerji) + 1e-9))
    artis = np.maximum(0, np.diff(log_e, prepend=log_e[0]))
    if artis.max() <= 0:
        return np.array([]), np.array([])
    aralik = max(1, int(en_az_aralik * sr / HOP))
    tepeler, _ = find_peaks(artis, height=0.15 * artis.max(), distance=aralik)
    if not len(tepeler):
        return np.array([]), np.array([])
    # tepe anından hemen sonraki ~70 ms içindeki enerji (vuruşun gövdesi)
    govde = lambda e: np.array([e[t:t + 3].max() for t in tepeler])
    pg, hg = govde(p_enerji), govde(h_enerji)
    seviye = pg / (np.percentile(p_enerji + h_enerji, 95) + 1e-9)
    baskin = pg / (pg + hg + 1e-9)
    tut = (seviye >= min_seviye) & (baskin >= min_baskin)
    seviye = seviye / (np.percentile(seviye[tut], 90) + 1e-9) if tut.any() else seviye
    tepeler, seviye = tepeler[tut], seviye[tut]
    return tepeler * HOP / sr, np.clip(np.sqrt(seviye), 0, 1)


def _zarf(dizi, pencere=6):
    """Sivri vuruşları ~0.14 sn boyunca tutan zarf (vurmalı katman için)."""
    from scipy.ndimage import maximum_filter1d
    return maximum_filter1d(dizi, size=pencere)


def _kareye(dizi, sure):
    """HOP çözünürlüğündeki diziyi 0.1 sn'lik N_KARE kareye indirir (ortalama)."""
    zaman = np.arange(len(dizi)) * HOP / SR
    kenar = np.arange(N_KARE + 1) * ADIM
    idx = np.clip(np.searchsorted(zaman, kenar), 0, len(dizi))
    sonuc = np.zeros(N_KARE)
    for i in range(N_KARE):
        if idx[i + 1] > idx[i]:
            sonuc[i] = dizi[idx[i]:idx[i + 1]].mean()
        elif i:
            sonuc[i] = sonuc[i - 1] if kenar[i] < sure else 0
    return sonuc


def _yumusat(x, pencere=10):
    k = np.ones(pencere) / pencere
    return np.convolve(x, k, mode="same")


def _altyazi_olaylari(guc, bas, vurmali, sure):
    """Katman eğrilerinin değişiminden altyazı olayları üretir: [(zaman, kod, parametre)]."""
    n = min(N_KARE, int(sure / ADIM))
    g, b, v = _yumusat(guc)[:n], _yumusat(bas)[:n], _yumusat(vurmali)[:n]
    olaylar = []

    # Açılış: ilk 2 saniyede hangi katmanlar var?
    maske = (1 if v[:20].mean() > 0.3 else 0) | (2 if b[:20].mean() > 0.3 else 0) | 4
    olaylar.append((0.0, ACILIS, maske))

    def gecisler(x, acik_esik, kapali_esik, kod_ac, kod_kapa, sure_kare=15):
        """Katman eşiği geçip en az 1.5 sn o tarafta kalırsa olay say (kısa dalgalanmalar sayılmaz)."""
        durum = x[:20].mean() > (acik_esik + kapali_esik) / 2
        for i in range(20, n - 5):
            sonra = x[i:i + sure_kare].mean()
            if not durum and x[i] > acik_esik and sonra > acik_esik * 0.85:
                durum = True; olaylar.append((i * ADIM, kod_ac, 0))
            elif durum and x[i] < kapali_esik and sonra < kapali_esik * 1.3:
                durum = False; olaylar.append((i * ADIM, kod_kapa, 0))

    gecisler(v, 0.22, 0.10, DAVUL_GIRDI, DAVUL_CEKILDI)
    gecisler(b, 0.40, 0.15, BAS_GIRDI, BAS_CEKILDI)

    # Doruk (nakarat gibi) ve sakinleşme: şarkının kendi enerji dağılımına göre
    ust, orta = np.percentile(g, 85), np.percentile(g, 50)
    sinir = (ust + orta) / 2
    durum = "normal"
    for i in range(30, n):
        once = g[max(0, i - 30):i - 10].mean()          # 1-3 sn öncesi
        if durum != "doruk" and g[i] >= ust and once < sinir and ust - orta > 0.08:
            olaylar.append((i * ADIM, DORUK, 0)); durum = "doruk"
        elif durum == "doruk" and g[i] < sinir:
            olaylar.append((i * ADIM, SAKIN, 0)); durum = "normal"
    # Yükseliş: 3 sn boyunca sürekli artan enerji
    for i in range(30, n - 1, 10):
        parca = g[i - 30:i]
        if parca[-1] - parca[0] > 0.3 and np.all(np.diff(parca[::5]) > 0):
            olaylar.append((i * ADIM, YUKSELIS, 0))

    # Sırala. Aynı türden olaylar (ör. iki "yükseliş") 2.5 sn'den yakınsa sonrakini at;
    # farklı türler (ör. "davul çekildi" + "sakinleşti") aynı anda olabilir, uygulama birleştirir.
    grup = {ACILIS: 0, DAVUL_GIRDI: 1, DAVUL_CEKILDI: 1, BAS_GIRDI: 2, BAS_CEKILDI: 2,
            DORUK: 3, SAKIN: 3, YUKSELIS: 4}
    olaylar.sort(key=lambda o: o[0])
    temiz, son = [], {}
    for o in olaylar:
        g = grup[o[1]]
        if g in son and o[0] - son[g] < 2.5:
            continue
        son[g] = o[0]
        temiz.append(o)
    return temiz[:KAP_ALTYAZI]


def analiz_et(dosya):
    """Bir mp3'ü analiz eder. (kayıt_baytları, meta) döner; meta duygu hesabı için."""
    import librosa
    from scipy.signal import find_peaks

    y, sr = librosa.load(dosya, sr=SR, mono=True, duration=30)
    if len(y) < sr * 5:
        return None
    sure = len(y) / sr
    S = np.abs(librosa.stft(y, n_fft=2048, hop_length=HOP))
    frekans = librosa.fft_frequencies(sr=sr, n_fft=2048)
    H, P = librosa.decompose.hpss(S, margin=(1.0, 2.0))   # harmonik / perküsif
    H2, P2, S2 = H ** 2, P ** 2, S ** 2

    # --- Olaylar (vuruşlar) ---
    kick_t, kick_g = _olaylar(_bant_enerji(P2, frekans, 40, 150), _bant_enerji(H2, frekans, 40, 150), sr, 0.22, 0.10, 0.05)
    tiz_t, tiz_g = _olaylar(_bant_enerji(P2, frekans, 2000, 10000), _bant_enerji(H2, frekans, 2000, 10000), sr, 0.12, 0.10, 0.45)
    onset = librosa.onset.onset_strength(S=librosa.amplitude_to_db(S), sr=sr, hop_length=HOP)
    tempo = float(librosa.feature.tempo(onset_envelope=onset, sr=sr, hop_length=HOP)[0])
    aralik = max(1, int(0.5 * 60 / max(tempo, 1) * sr / HOP))
    tepe, _ = find_peaks(onset, distance=aralik, height=np.percentile(onset, 75))
    vurus_t = tepe * HOP / sr

    # --- Eğriler (0.1 sn) ---
    toplam = S2.sum(axis=0)
    olcek = np.sqrt(np.percentile(toplam, 98)) + 1e-9      # şarkının kendi "en yüksek" seviyesi
    def genlik(e, taban=None):
        """Katmanı kendi tepe seviyesine göre 0..1'e ölçekler. 'taban': katman çok zayıfsa
        (ör. davulsuz şarkı) gürültü 1'e şişirilmesin diye toplam sese göre alt sınır."""
        a = np.sqrt(e)
        payda = np.percentile(a, 98) if taban is None else max(np.percentile(a, 98), taban * olcek)
        return np.clip(a / (payda + 1e-9), 0, 1)
    merkez = (frekans[:, None] * S).sum(axis=0) / (S.sum(axis=0) + 1e-9)
    log_f = np.log10(np.clip(merkez, 300, 4000))
    renk = (log_f - np.log10(300)) / (np.log10(4000) - np.log10(300))
    egriler = {
        "renk": _kareye(renk, sure),
        "guc": _kareye(genlik(toplam), sure),
        "bas": _kareye(genlik(_bant_enerji(H2, frekans, 40, 250), 0.35), sure),
        "melodi": _kareye(genlik(_bant_enerji(H2, frekans, 300, 3000), 0.3), sure),
        "vurmali": _kareye(_zarf(genlik(P2.sum(axis=0), 0.25)), sure),
    }

    # --- Spektrogram (dokunma ekranı): 32 mel bant x 150 kare, 0-15 ---
    mel = librosa.feature.melspectrogram(S=S2, sr=sr, n_mels=SPEK_BANT, fmin=30, fmax=8000)
    db = librosa.power_to_db(mel, ref=np.max)                # 0 dB = şarkının en yüksek noktası
    sutun = np.clip((np.arange(db.shape[1]) * HOP / SR / 0.2).astype(int), 0, SPEK_KARE - 1)
    spek = np.full((SPEK_BANT, SPEK_KARE), -80.0)
    for j in range(SPEK_KARE):
        m = sutun == j
        if m.any():
            spek[:, j] = db[:, m].mean(axis=1)
    spek = np.clip((spek + 50) / 50, 0, 1)                  # son 50 dB'lik aralık
    spek4 = np.round(spek * 15).astype(np.uint8)            # 4 bit

    # --- Ton ve mod ---
    chroma = librosa.feature.chroma_stft(S=H2, sr=sr).mean(axis=1)
    en_iyi = (-2.0, 0, 1)
    for ton in range(12):
        for mod, profil in ((1, MAJOR), (0, MINOR)):
            r = np.corrcoef(chroma, np.roll(profil, ton))[0, 1]
            if r > en_iyi[0]:
                en_iyi = (r, ton, mod)
    _, ton, mod = en_iyi

    altyazi = _altyazi_olaylari(egriler["guc"], egriler["bas"], egriler["vurmali"], sure)

    # --- Kaydı paketle ---
    kayit = bytearray(KAYIT_BOYU)
    kick_n, tiz_n, vurus_n = min(len(kick_t), KAP_KICK), min(len(tiz_t), KAP_TIZ), min(len(vurus_t), KAP_VURUS)
    struct.pack_into("<BBBBBBBBB", kayit, 0, 2, 0, ton, mod, int(np.clip(round(tempo), 0, 255)),
                     kick_n, tiz_n, vurus_n, len(altyazi))
    o = BASLIK
    for ad in EGRI_ADLARI:
        kayit[o:o + N_KARE] = np.round(np.clip(egriler[ad], 0, 1) * 255).astype(np.uint8).tobytes()
        o += N_KARE
    duz = spek4.T.reshape(-1)                                # kare kare: her karede 32 bant
    kayit[o:o + SPEK_BOYU] = ((duz[0::2] << 4) | duz[1::2]).astype(np.uint8).tobytes()
    o += SPEK_BOYU

    def olay_yaz(o, zaman, guc, kap):
        for i in range(min(len(zaman), kap)):
            t10 = int(min(round(zaman[i] * 100), 4095))
            g4 = int(np.clip(round(guc[i] * 15), 1, 15)) if guc is not None else 15
            struct.pack_into("<H", kayit, o + 2 * i, (g4 << 12) | t10)
        return o + 2 * kap

    o = olay_yaz(o, kick_t, kick_g, KAP_KICK)
    o = olay_yaz(o, tiz_t, tiz_g, KAP_TIZ)
    o = olay_yaz(o, vurus_t, None, KAP_VURUS)
    for i, (t, kod, param) in enumerate(altyazi):
        struct.pack_into("<HBB", kayit, o + 4 * i, int(round(t * 100)), kod, param)

    meta = {
        "enerji": float(np.sqrt(toplam.mean())),            # mutlak yükseklik (şarkılar arası kıyas)
        "yogunluk": (kick_n + tiz_n) / sure,                 # saniyedeki vuruş sayısı
        "tempo": tempo, "mod": int(mod),
    }
    return bytes(kayit), meta


def duygu_kodlari(metalar):
    """Tüm şarkılar analiz edildikten sonra her şarkıya duygu kodu verir.
    Russell'ın duygu modeli: uyarılma (enerji + tempo + vuruş yoğunluğu) x değerlik (majorsa/minör).
      0 Enerjik/neşeli  1 Güçlü/gergin  2 Huzurlu/sakin  3 Hüzünlü/duygusal"""
    from scipy.stats import rankdata
    anahtarlar = list(metalar)
    sira = lambda ad: rankdata([metalar[k][ad] for k in anahtarlar]) / len(anahtarlar)
    uyarilma = (sira("enerji") + sira("tempo") + sira("yogunluk")) / 3
    sonuc = {}
    for k, u in zip(anahtarlar, uyarilma):
        majorsa = metalar[k]["mod"] == 1
        sonuc[k] = (0 if majorsa else 1) if u >= 0.5 else (2 if majorsa else 3)
    return sonuc
