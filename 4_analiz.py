# 4_analiz.py
# ADIM 4: Veri madenciliği (kümeleme + boyut indirgeme)
#
#  - Şarkı bilgilerini ve ses özelliklerini birleştirir
#  - Özellikleri standartlaştırır (hepsi aynı ölçekte olsun diye)
#  - PCA ile 2 boyuta indirir (haritada çizmek için)
#  - K-Means ile şarkıları sese göre kümelere ayırır
#    (en iyi küme sayısını silhouette skoruyla seçer)
#  - Kümeler ile kategoriler ne kadar örtüşüyor, onu yazdırır
#
# Çalıştırma: python 4_analiz.py

import pandas as pd
from sklearn.preprocessing import StandardScaler
from sklearn.decomposition import PCA
from sklearn.cluster import KMeans
from sklearn.metrics import silhouette_score, adjusted_rand_score

from ayarlar import TEMIZ_CSV, OZELLIK_CSV, ANALIZ_CSV, OZELLIKLER

# --- 1) Birleştir -------------------------------------------------------
sarkilar = pd.read_csv(TEMIZ_CSV)
ozellik = pd.read_csv(OZELLIK_CSV)
veri = sarkilar.merge(ozellik, on="deezer_id")   # sadece sesi olan şarkılar
print(f"Ses özelliği olan şarkı sayısı: {len(veri)}")

# --- 2) Standartlaştır (ortalama 0, std 1) ------------------------------
X = StandardScaler().fit_transform(veri[OZELLIKLER])

# --- 3) PCA: 33 özelliği 2 boyuta indir --------------------------------
pca = PCA(n_components=2, random_state=42)
iki_boyut = pca.fit_transform(X)
veri["pca_x"], veri["pca_y"] = iki_boyut[:, 0], iki_boyut[:, 1]
print(f"PCA 2 bileşenin açıkladığı varyans: %{100 * pca.explained_variance_ratio_.sum():.1f}")

# --- 4) K-Means: en iyi k'yı bul ----------------------------------------
print("\nk  silhouette")
en_iyi_k, en_iyi_skor = 2, -1
for k in range(3, 11):   # 3'ten 10'a kadar küme sayılarını dene
    etiket = KMeans(n_clusters=k, n_init=10, random_state=42).fit_predict(X)
    skor = silhouette_score(X, etiket, sample_size=min(3000, len(X)), random_state=42)
    print(f"{k:2d} {skor:.3f}")
    if skor > en_iyi_skor:
        en_iyi_k, en_iyi_skor = k, skor
print(f"Seçilen küme sayısı: {en_iyi_k}")

veri["kume"] = KMeans(n_clusters=en_iyi_k, n_init=10, random_state=42).fit_predict(X)

# --- 5) Kümeler kategorilerle örtüşüyor mu? ------------------------------
# Adjusted Rand Index: 1 = tam örtüşme, 0 = rastgele
ari = adjusted_rand_score(veri["kategori"], veri["kume"])
print(f"\nKüme - kategori örtüşmesi (ARI): {ari:.3f}")
print("\nHer kümede en çok görülen 3 kategori:")
tablo = pd.crosstab(veri["kume"], veri["kategori"], normalize="index") * 100
for kume, satir in tablo.iterrows():
    ilk3 = satir.sort_values(ascending=False).head(3)
    yazi = ", ".join(f"{kat} %{oran:.0f}" for kat, oran in ilk3.items() if oran > 0)
    print(f"  Küme {kume} ({(veri['kume'] == kume).sum()} şarkı): {yazi}")

veri.to_csv(ANALIZ_CSV, index=False)
print(f"\nKaydedildi -> {ANALIZ_CSV}")
