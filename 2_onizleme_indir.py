# 2_onizleme_indir.py
# ADIM 2: Deezer'dan 30 saniyelik önizlemeleri indirme
#
# Her şarkı için:
#   1) https://api.deezer.com/track/{deezer_id} adresinden şarkı bilgisini al
#   2) İçindeki "preview" linkinden mp3 dosyasını indir
#   3) onizlemeler/{deezer_id}.mp3 olarak kaydet
#
# Özellikler:
#   - İlerleme çubuğu (tqdm) gösterir, ne kadar kaldığını görürsün.
#   - Zaman aşımı / hata olursa birkaç kez yeniden dener.
#   - Daha önce indirilen dosyaları atlar: yarıda kesersen (Ctrl+C)
#     tekrar çalıştırdığında kaldığı yerden devam eder.
#
# Çalıştırma:            python 2_onizleme_indir.py
# Önce 20 şarkıyla dene: python 2_onizleme_indir.py 20

import sys
import time
from concurrent.futures import ThreadPoolExecutor, as_completed

import pandas as pd
import requests
from tqdm import tqdm

from ayarlar import ONIZLEME, TEMIZ_CSV, INDIRME_CSV

API = "https://api.deezer.com/track/"
ES_ZAMANLI = 4        # aynı anda kaç şarkı indirilsin (Deezer ~50 istek/5 sn sınırı var)
ZAMAN_ASIMI = 15      # bir isteğin en fazla kaç saniye bekleyeceği
DENEME_SAYISI = 4     # hata olursa kaç kez denensin

ONIZLEME.mkdir(exist_ok=True)
oturum = requests.Session()   # aynı bağlantıyı tekrar kullanmak daha hızlı


def get_istegi(url):
    """URL'ye istek atar; hata olursa bekleyip yeniden dener."""
    for deneme in range(1, DENEME_SAYISI + 1):
        try:
            cevap = oturum.get(url, timeout=ZAMAN_ASIMI)
            if cevap.status_code == 200:
                return cevap
            # 429 = çok fazla istek. 5xx = sunucu hatası. Bekleyip tekrar dene.
        except requests.RequestException:
            pass  # bağlantı koptu / zaman aşımı -> tekrar dene
        time.sleep(2 * deneme)   # 2, 4, 6 ... saniye bekle
    return None


def sarki_indir(deezer_id):
    """Tek bir şarkının önizlemesini indirir. (id, durum) döndürür."""
    dosya = ONIZLEME / f"{deezer_id}.mp3"

    # Daha önce indirildiyse atla (kaldığı yerden devam etme mantığı)
    if dosya.exists() and dosya.stat().st_size > 10_000:
        return deezer_id, "zaten_var"

    # 1) Şarkı bilgisini al. Deezer kota aşımında 200 döndürüp içine
    #    {"error": {"code": 4}} yazar, onu da yakalayıp tekrar deniyoruz.
    for _ in range(DENEME_SAYISI):
        cevap = get_istegi(API + str(deezer_id))
        if cevap is None:
            return deezer_id, "api_hatasi"
        bilgi = cevap.json()
        hata = bilgi.get("error")
        if hata and hata.get("code") == 4:     # kota aşıldı
            time.sleep(5)
            continue
        break

    if bilgi.get("error"):
        return deezer_id, "bulunamadi"         # şarkı Deezer'dan kalkmış
    link = bilgi.get("preview")
    if not link:
        return deezer_id, "onizleme_yok"       # bazı şarkıların önizlemesi yok

    # 2) mp3'ü indir. Önce .part uzantısıyla yazıp sonra adını değiştiriyoruz;
    #    böylece yarım kalan dosya "indirildi" sanılmaz.
    mp3 = get_istegi(link)
    if mp3 is None:
        return deezer_id, "indirme_hatasi"
    gecici = dosya.with_suffix(".part")
    gecici.write_bytes(mp3.content)
    gecici.replace(dosya)
    return deezer_id, "indirildi"


def main():
    sarkilar = pd.read_csv(TEMIZ_CSV)
    idler = sarkilar["deezer_id"].tolist()

    # Komut satırından sayı verilirse sadece o kadar şarkı dene (test için)
    if len(sys.argv) > 1:
        idler = idler[: int(sys.argv[1])]

    zaten = sum((ONIZLEME / f"{i}.mp3").exists() for i in idler)
    print(f"{len(idler)} şarkı var, {zaten} tanesi daha önce indirilmiş.")
    print("Durdurmak için Ctrl+C. Tekrar çalıştırınca kaldığı yerden devam eder.\n")

    durumlar = {}
    sayac = {}
    # ThreadPoolExecutor: birkaç şarkıyı aynı anda indirmemizi sağlar
    with ThreadPoolExecutor(max_workers=ES_ZAMANLI) as havuz:
        isler = [havuz.submit(sarki_indir, i) for i in idler]
        cubuk = tqdm(as_completed(isler), total=len(isler), desc="İndiriliyor", unit="şarkı")
        try:
            for is_ in cubuk:
                deezer_id, durum = is_.result()
                durumlar[deezer_id] = durum
                sayac[durum] = sayac.get(durum, 0) + 1
                cubuk.set_postfix(sayac)   # çubuğun yanında sayıları göster
        except KeyboardInterrupt:
            print("\nDurduruldu. Bekleyen işler iptal ediliyor...")
            for is_ in isler:
                is_.cancel()

    # Her şarkının durumunu kaydet (hangi şarkılar indirilemedi görmek için)
    tablo = pd.DataFrame(list(durumlar.items()), columns=["deezer_id", "durum"])
    tablo.to_csv(INDIRME_CSV, index=False)
    print("\nÖzet:", sayac)
    print(f"Durum tablosu: {INDIRME_CSV}")


if __name__ == "__main__":
    main()
