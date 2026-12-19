# 3_ozellik_cikar.py
# ADIM 3: Ses (frekans) özelliklerini çıkarma
#
# onizlemeler/ klasöründeki her mp3 için librosa ile sayısal özellikler
# hesaplar ve veri/ozellikler.csv dosyasına yazar.
#
# Hesaplanan özellikler (hepsi 30 saniyenin ortalaması):
#   tempo          : dakikadaki vuruş sayısı (BPM)
#   enerji         : RMS, yani ortalama ses yüksekliği
#   parlaklik      : spektral merkez (Hz). Yüksekse ses "parlak/tiz",
#                    düşükse "koyu/bas ağırlıklı"
#   bant_genisligi : frekansların merkez etrafında ne kadar yayıldığı
#   rolloff        : enerjinin %85'inin altında kaldığı frekans
#   zcr            : sıfır geçiş oranı (gürültülü/perküsif seslerde yüksek)
#   bas_orani      : 250 Hz altındaki enerjinin toplam enerjiye oranı
#   dinamik        : ses yüksekliğinin ne kadar değiştiği (RMS std)
#   mfcc_1..13     : ses renginin (tını) özeti
#   chroma_1..12   : 12 notanın (Do, Do#, ... Si) ağırlığı
#
# Çalıştırma: python 3_ozellik_cikar.py
# Yarıda kesersen tekrar çalıştır, hesaplananları atlar.

import os
from concurrent.futures import ProcessPoolExecutor, as_completed

import numpy as np
import pandas as pd
import librosa
from tqdm import tqdm

from ayarlar import ONIZLEME, OZELLIK_CSV

SR = 22050            # örnekleme hızı (saniyedeki örnek sayısı)
KAYIT_ARALIGI = 50    # her 50 şarkıda bir dosyaya kaydet


def ozellik_hesapla(dosya):
    """Bir mp3 dosyasından özellik sözlüğü döndürür."""
    y, sr = librosa.load(dosya, sr=SR, mono=True, duration=30)
    if len(y) < sr * 5:              # 5 saniyeden kısa / bozuk dosya
        return None

    # Spektrum (frekans x zaman tablosu). Bir kez hesaplayıp tekrar kullanıyoruz.
    S = np.abs(librosa.stft(y))
    frekanslar = librosa.fft_frequencies(sr=sr)

    # Tempo: "onset" (notaların başladığı anlar) şiddetinden hesaplanır
    onset = librosa.onset.onset_strength(y=y, sr=sr)
    tempo = float(librosa.feature.tempo(onset_envelope=onset, sr=sr)[0])

    rms = librosa.feature.rms(S=S)[0]
    guc = S ** 2
    bas_orani = guc[frekanslar < 250].sum() / (guc.sum() + 1e-10)

    mfcc = librosa.feature.mfcc(y=y, sr=sr, n_mfcc=13)
    chroma = librosa.feature.chroma_stft(S=guc, sr=sr)

    ozellik = {
        "deezer_id": int(os.path.basename(dosya).split(".")[0]),
        "tempo": tempo,
        "enerji": float(rms.mean()),
        "parlaklik": float(librosa.feature.spectral_centroid(S=S, sr=sr).mean()),
        "bant_genisligi": float(librosa.feature.spectral_bandwidth(S=S, sr=sr).mean()),
        "rolloff": float(librosa.feature.spectral_rolloff(S=S, sr=sr).mean()),
        "zcr": float(librosa.feature.zero_crossing_rate(y).mean()),
        "bas_orani": float(bas_orani),
        "dinamik": float(rms.std()),
    }
    for i in range(13):
        ozellik[f"mfcc_{i+1}"] = float(mfcc[i].mean())
    for i in range(12):
        ozellik[f"chroma_{i+1}"] = float(chroma[i].mean())
    return ozellik


def guvenli_hesapla(dosya):
    """Bozuk bir dosya bütün programı durdurmasın diye hatayı yakalar."""
    try:
        return ozellik_hesapla(dosya)
    except Exception as hata:
        print(f"\nAtlandı {os.path.basename(dosya)}: {hata}")
        return None


def main():
    dosyalar = sorted(ONIZLEME.glob("*.mp3"))
    if not dosyalar:
        print("onizlemeler/ klasörü boş. Önce 2_onizleme_indir.py çalıştır.")
        return

    # Daha önce hesaplananları oku, onları tekrar hesaplama
    if OZELLIK_CSV.exists():
        eski = pd.read_csv(OZELLIK_CSV)
        bitti = set(eski["deezer_id"])
        satirlar = eski.to_dict("records")
    else:
        bitti, satirlar = set(), []
    yapilacak = [str(d) for d in dosyalar if int(d.stem) not in bitti]
    print(f"{len(dosyalar)} mp3 var, {len(bitti)} tanesi zaten hesaplanmış, "
          f"{len(yapilacak)} kaldı.")

    # İşlemcinin çekirdeklerini paralel kullan (bir çekirdek boş kalsın)
    cekirdek = max(1, (os.cpu_count() or 2) - 1)
    with ProcessPoolExecutor(max_workers=cekirdek) as havuz:
        isler = [havuz.submit(guvenli_hesapla, d) for d in yapilacak]
        for n, is_ in enumerate(tqdm(as_completed(isler), total=len(isler),
                                     desc="Özellik çıkarılıyor", unit="şarkı"), 1):
            sonuc = is_.result()
            if sonuc:
                satirlar.append(sonuc)
            if n % KAYIT_ARALIGI == 0:      # ara kayıt
                pd.DataFrame(satirlar).to_csv(OZELLIK_CSV, index=False)

    pd.DataFrame(satirlar).to_csv(OZELLIK_CSV, index=False)
    print(f"Bitti: {len(satirlar)} şarkının özellikleri -> {OZELLIK_CSV}")


# Windows'ta paralel işlem için bu satır ŞART
if __name__ == "__main__":
    main()
