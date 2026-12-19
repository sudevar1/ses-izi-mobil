# 5_mobil_veri.py
# ADIM 5: Mobil uygulama için veri paketi hazırlama
#
# 4_analiz.py'nin çıktısını (veri/analiz.csv) ve onizlemeler/ klasöründeki
# mp3'leri okuyup mobil uygulamanın içine gömülecek 3 küçük JSON dosyası üretir:
#
#   mobil/assets/veri/sarkilar.json     : şarkı bilgileri + benzerlik vektörleri
#   mobil/assets/veri/istatistik.json   : kategori grafikleri, ısı haritaları, özet
#   mobil/assets/veri/hisset.bin        : "Hisset" sekmesi için katmanlı ses analizi (hisset_analiz.py)
#   mobil/assets/veri/hisset_duzen.json : hisset.bin'in bayt düzeni
#
# Böylece telefon uygulaması bilgisayara bağlı olmadan (offline) çalışır;
# sadece şarkıyı çalarken Deezer'dan 30 sn önizlemeyi internetten çeker.
#
# Çalıştırma: python 5_mobil_veri.py
# Hisset analizi şarkı başına ~1-2 sn sürer ve veri/hisset_v2/ klasörüne önbelleklenir;
# yarıda kesersen tekrar çalıştır, sadece kalan şarkılar hesaplanır.

import json
import os
from concurrent.futures import ProcessPoolExecutor, as_completed

import numpy as np
import pandas as pd
from sklearn.metrics import adjusted_rand_score
from sklearn.preprocessing import StandardScaler
from tqdm import tqdm

from ayarlar import ANALIZ_CSV, NOTALAR, ONIZLEME, OZELLIK_ADLARI, OZELLIKLER, PROJE, VERI

MOBIL_VERI = PROJE / "mobil" / "assets" / "veri"
HISSET_ONBELLEK = VERI / "hisset_v2"     # şarkı başına <id>.bin + <id>.json
ANA = list(OZELLIK_ADLARI.keys())   # radar / kategori grafiklerindeki 8 özellik


def yuvarla(x, n=3):
    return float(round(float(x), n))


# ------------------------------------------------------------------------
# 1) Şarkılar + benzerlik vektörleri
# ------------------------------------------------------------------------
def sarkilar_paketi(veri):
    # Web uygulamasıyla aynı: StandardScaler + kosinüs benzerliği.
    # Vektörleri birim uzunluğa getiriyoruz; telefonda kosinüs = basit iç çarpım.
    X = StandardScaler().fit_transform(veri[OZELLIKLER])
    X = X / (np.linalg.norm(X, axis=1, keepdims=True) + 1e-12)

    yuzdelik = (veri[ANA].rank(pct=True) * 100).round().astype(int)   # radar için 0-100
    chroma = veri[[f"chroma_{i}" for i in range(1, 13)]].values
    notalar = [NOTALAR[i] for i in chroma.argmax(axis=1)]

    liste = []
    for i, r in veri.reset_index(drop=True).iterrows():
        liste.append({
            "id": int(r["deezer_id"]),
            "s": r["sarki"], "a": r["sanatci"], "aid": r["artist_id"],
            "al": r["album"] if isinstance(r["album"], str) else "",
            "k": r["kategori"],
            "kp": r["kapak"] if isinstance(r["kapak"], str) else "",
            "x": yuvarla(r["pca_x"]), "y": yuvarla(r["pca_y"]),
            "ku": int(r["kume"]),
            "n": notalar[i],
            "pop": int(r.get("populerlik", 0) or 0),
            "f": {o: yuvarla(r[o], 4) for o in ANA},            # gerçek değerler
            "p": yuzdelik.iloc[i].tolist(),                       # yüzdelik sıra
            "v": [yuvarla(d, 4) for d in X[i]],                   # birim vektör
        })
    return {"ozellikler": ANA,
            "ozellik_adlari": {o: OZELLIK_ADLARI[o] for o in ANA},
            "sarkilar": liste}


# ------------------------------------------------------------------------
# 2) İstatistikler (Kategoriler ve Harita sekmeleri için)
# ------------------------------------------------------------------------
def istatistik_paketi(veri):
    kategoriler = sorted(veri["kategori"].unique())

    # Kutu grafiği değerleri: her özellik ve kategori için çeyrekler + bıyıklar
    kutu = {}
    for o in ANA:
        kutu[o] = {}
        for kat, grup in veri.groupby("kategori"):
            d = grup[o].dropna().values
            q1, med, q3 = np.percentile(d, [25, 50, 75])
            iqr = q3 - q1
            alt = d[d >= q1 - 1.5 * iqr].min()
            ust = d[d <= q3 + 1.5 * iqr].max()
            kutu[o][kat] = [yuvarla(v, 4) for v in (alt, q1, med, q3, ust)]

    # Türlerin ses parmak izi: kategori ortalamasının z-skoru
    z = (veri[ANA] - veri[ANA].mean()) / veri[ANA].std()
    z["kategori"] = veri["kategori"]
    ort = z.groupby("kategori").mean().reindex(kategoriler)
    parmak_izi = [[yuvarla(v, 2) for v in satir] for satir in ort.values]

    # Kümeler hangi türlerden oluşuyor? (satır yüzdesi)
    capraz = pd.crosstab(veri["kume"], veri["kategori"], normalize="index") * 100
    capraz = capraz.reindex(columns=kategoriler, fill_value=0)

    return {
        "kategoriler": kategoriler,
        "kutu": kutu,
        "parmak_izi": parmak_izi,
        "kumeler": [int(k) for k in capraz.index],
        "capraz": [[int(round(v)) for v in satir] for satir in capraz.values],
        "ozet": {
            "sarki": int(len(veri)),
            "sanatci": int(veri["sanatci"].nunique()),
            "kume": int(veri["kume"].nunique()),
            "ari": yuvarla(adjusted_rand_score(veri["kategori"], veri["kume"])),
        },
    }


# ------------------------------------------------------------------------
# 3) Hisset serileri (app.py'deki zaman_serisi fonksiyonunun aynısı)
# ------------------------------------------------------------------------
def hisset_hesapla(dosya):
    """Bir şarkıyı analiz edip önbelleğe yazar. (id, başarılı mı) döner."""
    import hisset_analiz
    anahtar = os.path.basename(dosya).split(".")[0]
    try:
        sonuc = hisset_analiz.analiz_et(dosya)
        if sonuc is None:
            return anahtar, False
        kayit, meta = sonuc
        (HISSET_ONBELLEK / f"{anahtar}.bin").write_bytes(kayit)
        (HISSET_ONBELLEK / f"{anahtar}.json").write_text(json.dumps(meta), "utf-8")
        return anahtar, True
    except Exception as hata:
        print(f"\nAtlandı {os.path.basename(dosya)}: {hata}")
        return anahtar, False


def hisset_paketi(idler):
    """Tüm şarkıların kayıtlarını, sarkilar.json'daki sırayla tek bir hisset.bin'de birleştirir."""
    import hisset_analiz as ha
    HISSET_ONBELLEK.mkdir(exist_ok=True)
    hazir = sum((HISSET_ONBELLEK / f"{i}.bin").exists() for i in idler)
    yapilacak = [str(ONIZLEME / f"{i}.mp3") for i in idler
                 if not (HISSET_ONBELLEK / f"{i}.bin").exists() and (ONIZLEME / f"{i}.mp3").exists()]
    mp3_yok = len(idler) - hazir - len(yapilacak)
    print(f"Hisset: {hazir} şarkı önbellekte, {len(yapilacak)} analiz edilecek"
          + (f", {mp3_yok} şarkının mp3'ü yok (atlanacak)." if mp3_yok else "."))
    if yapilacak:
        cekirdek = max(1, (os.cpu_count() or 2) - 1)
        with ProcessPoolExecutor(max_workers=cekirdek) as havuz:
            isler = [havuz.submit(hisset_hesapla, d) for d in yapilacak]
            for is_ in tqdm(as_completed(isler), total=len(isler), desc="Hisset analizi", unit="şarkı"):
                is_.result()

    # Duygu kodu tüm şarkılara göre (göreli) hesaplanır, sonra başlığa yazılır
    metalar = {}
    for i in idler:
        m = HISSET_ONBELLEK / f"{i}.json"
        if m.exists():
            metalar[str(i)] = json.loads(m.read_text("utf-8"))
    duygular = ha.duygu_kodlari(metalar) if metalar else {}

    paket = bytearray(ha.KAYIT_BOYU * len(idler))     # analizi olmayan şarkının kaydı sıfır kalır
    var = 0
    for sira, i in enumerate(idler):
        dosya = HISSET_ONBELLEK / f"{i}.bin"
        if not dosya.exists():
            continue
        kayit = bytearray(dosya.read_bytes())
        kayit[1] = duygular.get(str(i), 0)
        paket[sira * ha.KAYIT_BOYU:(sira + 1) * ha.KAYIT_BOYU] = kayit
        var += 1
    print(f"Hisset paketi: {var}/{len(idler)} şarkı")
    return bytes(paket), ha.DUZEN


def yaz(ad, nesne):
    yol = MOBIL_VERI / ad
    yol.write_text(json.dumps(nesne, ensure_ascii=False, separators=(",", ":")), "utf-8")
    print(f"  {yol.relative_to(PROJE)}  ({yol.stat().st_size / 1024:.0f} KB)")


def main():
    if not ANALIZ_CSV.exists():
        print("veri/analiz.csv yok. Önce 1, 2, 3 ve 4 numaralı scriptleri çalıştır.")
        return
    MOBIL_VERI.mkdir(parents=True, exist_ok=True)
    veri = pd.read_csv(ANALIZ_CSV).dropna(subset=OZELLIKLER).reset_index(drop=True)
    print(f"{len(veri)} şarkı mobil pakete hazırlanıyor...")

    sarkilar = sarkilar_paketi(veri)
    istatistik = istatistik_paketi(veri)
    hisset_bin, hisset_duzen = hisset_paketi(veri["deezer_id"].tolist())

    print("Yazılan dosyalar:")
    yaz("sarkilar.json", sarkilar)
    yaz("istatistik.json", istatistik)
    yaz("hisset_duzen.json", hisset_duzen)
    (MOBIL_VERI / "hisset.bin").write_bytes(hisset_bin)
    print(f"  mobil/assets/veri/hisset.bin  ({len(hisset_bin) / 1024 / 1024:.1f} MB)")
    eski = MOBIL_VERI / "hisset.json"           # eski sürümün dosyası artık kullanılmıyor
    if eski.exists():
        eski.unlink()
    print("\nBitti. Şimdi mobil/ klasöründe:  npx expo start")


if __name__ == "__main__":
    main()
