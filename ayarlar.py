# ayarlar.py
# Tüm scriptlerin ortak kullandığı klasör ve dosya yolları burada.
# Böylece bir yolu değiştirmek istersek tek yerden değiştiririz.

from pathlib import Path

# Bu dosyanın bulunduğu klasör = proje klasörü
PROJE = Path(__file__).parent

VERI = PROJE / "veri"                 # json ve csv dosyaları
ONIZLEME = PROJE / "onizlemeler"      # indirilen 30 saniyelik mp3'ler

SANATCI_JSON = VERI / "sanatcilar.json"
SARKI_JSON = VERI / "sarkilar.json"

TEMIZ_CSV = VERI / "sarkilar_temiz.csv"      # 1. adımın çıktısı
INDIRME_CSV = VERI / "indirme_durumu.csv"    # 2. adımın çıktısı
OZELLIK_CSV = VERI / "ozellikler.csv"        # 3. adımın çıktısı
ANALIZ_CSV = VERI / "analiz.csv"             # 4. adımın çıktısı

# Benzerlik ve kümelemede kullanacağımız ses özellikleri
# (3_ozellik_cikar.py bu sütunları üretir)
OZELLIKLER = (
    ["tempo", "enerji", "parlaklik", "bant_genisligi", "rolloff",
     "zcr", "bas_orani", "dinamik"]
    + [f"mfcc_{i}" for i in range(1, 14)]
    + [f"chroma_{i}" for i in range(1, 13)]
)

# Kullanıcıya gösterirken daha anlaşılır isimler
OZELLIK_ADLARI = {
    "tempo": "Tempo (BPM)",
    "enerji": "Enerji (RMS)",
    "parlaklik": "Parlaklık (spektral merkez, Hz)",
    "bant_genisligi": "Bant genişliği (Hz)",
    "rolloff": "Spektral rolloff (Hz)",
    "zcr": "Sıfır geçiş oranı",
    "bas_orani": "Bas oranı (<250 Hz)",
    "dinamik": "Dinamik (ses seviyesi değişimi)",
}

NOTALAR = ["Do", "Do#", "Re", "Re#", "Mi", "Fa", "Fa#", "Sol", "Sol#", "La", "La#", "Si"]
