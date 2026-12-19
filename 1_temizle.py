# 1_temizle.py
# ADIM 1: Veri temizleme
# sarkilar.json ve sanatcilar.json dosyalarını okur, sorunlu kayıtları
# düzeltir ve sonucu veri/sarkilar_temiz.csv olarak kaydeder.
#
# Çalıştırma:  python 1_temizle.py

import json
import pandas as pd
from ayarlar import SANATCI_JSON, SARKI_JSON, TEMIZ_CSV

# --- 1) Dosyaları oku ---------------------------------------------------
with open(SARKI_JSON, encoding="utf-8") as f:
    sarkilar = pd.DataFrame(json.load(f))
with open(SANATCI_JSON, encoding="utf-8") as f:
    sanatcilar = pd.DataFrame(json.load(f))

print(f"Okundu: {len(sarkilar)} şarkı, {len(sanatcilar)} sanatçı")
baslangic = len(sarkilar)

# --- 2) Metin alanlarındaki baştaki/sondaki boşlukları sil ---------------
for sutun in ["sarki", "sanatci", "album", "kategori", "ikincil_kategori"]:
    sarkilar[sutun] = sarkilar[sutun].fillna("").astype(str).str.strip()
sanatcilar["ad"] = sanatcilar["ad"].fillna("").astype(str).str.strip()

# --- 3) Deezer id'si olmayan şarkıları at (önizleme indiremeyiz) ---------
sarkilar = sarkilar.dropna(subset=["deezer_id"])
sarkilar["deezer_id"] = sarkilar["deezer_id"].astype("int64")

# --- 4) Tekrar eden kayıtları at ----------------------------------------
# a) Aynı deezer_id iki kez varsa ilkini tut
sarkilar = sarkilar.drop_duplicates(subset="deezer_id")
# b) Aynı sanatçının aynı isimli şarkısı (farklı albümlerde) varsa
#    en popüler olanı tut
sarkilar["_anahtar"] = sarkilar["sarki"].str.lower() + "|" + sarkilar["sanatci"].str.lower()
sarkilar = (sarkilar.sort_values("populerlik", ascending=False)
                    .drop_duplicates(subset="_anahtar")
                    .drop(columns="_anahtar"))

# Sanatçı tablosunda da aynı isim iki kez geçiyorsa (ör. çift kayıt)
# hayran sayısı yüksek olanı tut
sanatcilar["_ad"] = sanatcilar["ad"].str.lower()
cift = sanatcilar[sanatcilar.duplicated("_ad", keep=False)]
if len(cift):
    print("Çift kayıtlı sanatçılar:", sorted(cift["ad"].unique()))
sanatcilar = (sanatcilar.sort_values("deezer_hayran", ascending=False)
                        .drop_duplicates(subset="_ad"))

# --- 5) Şüpheli sanatçı adlarını raporla ---------------------------------
# "110", "163" gibi sadece rakamdan oluşan adlar gerçekten grup adı
# olabilir, bu yüzden silmiyoruz; sadece "supheli_ad" diye işaretliyoruz.
supheli = sanatcilar[sanatcilar["ad"].str.fullmatch(r"\d+") | (sanatcilar["ad"].str.len() < 3)]
print("Kontrol edilmesi gereken sanatçı adları:", list(supheli["ad"]))
sarkilar["supheli_ad"] = sarkilar["artist_id"].isin(supheli["artist_id"])

# --- 6) Sanatçı bilgisini (hayran sayısı) şarkılara ekle ------------------
sarkilar = sarkilar.merge(
    sanatcilar[["artist_id", "deezer_hayran"]], on="artist_id", how="left"
)
sarkilar["deezer_hayran"] = sarkilar["deezer_hayran"].fillna(0).astype(int)

# --- 7) Mantıksız süreleri temizle --------------------------------------
sarkilar = sarkilar[sarkilar["sure_sn"].fillna(0) > 0]

# --- 8) Kaydet ----------------------------------------------------------
sarkilar = sarkilar.sort_values(["kategori", "sanatci", "sarki"]).reset_index(drop=True)
sarkilar.to_csv(TEMIZ_CSV, index=False, encoding="utf-8")

print(f"Atılan kayıt: {baslangic - len(sarkilar)}")
print(f"Kalan şarkı: {len(sarkilar)}  ->  {TEMIZ_CSV}")
print("\nKategorilere göre şarkı sayısı:")
print(sarkilar["kategori"].value_counts().to_string())
