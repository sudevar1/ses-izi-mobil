# 6_soz_esle.py
# ADIM 6 (isteğe bağlı): Şarkı sözlerini 30 sn'lik önizlemeyle SES TANIMA kullanarak eşleme
#
# Sorun: LRCLIB'deki zaman damgalı sözler TAM şarkının zamanına göredir. Deezer önizlemesi ise
# şarkının ortasından bir yerden alınmış 30 sn'dir ve nereden alındığı bilinmez.
# Uygulamanın kendi tahmini (melodi girişleri) gerçek şarkılarda çoğu zaman tutmuyor.
#
# Bu script önizlemedeki vokali Whisper (faster-whisper) ile dinler:
#   1) LRCLIB'den şarkının zaman damgalı sözlerini bulur (veri/sozler/<id>.json önbelleği)
#   2) Önizlemeyi Türkçe konuşma tanımadan geçirir, her kelimenin önizlemedeki saniyesini alır
#      (veri/soz_tanima/<id>.json önbelleği)
#   3) Tanınan her kelimeyi söz satırlarındaki benzer kelimelerle eşler. Her eşleşme bir
#      "önizleme şarkının X. saniyesinden başlıyor" oyu verir; oyların toplandığı nokta = ofset.
#      Whisper bazı kelimeleri yanlış duysa bile doğru duyduğu kelimeler aynı noktada birikir.
#   4) Sonucu mobil/assets/veri/soz_ofset.json dosyasına yazar. Uygulama bu dosyada şarkıyı
#      bulursa ses tanıma eşlemesini kullanır, bulamazsa eski tahmine döner.
#
# Kurulum : pip install faster-whisper rapidfuzz
# Çalıştır: python 6_soz_esle.py              (en popüler 500 şarkı)
#           python 6_soz_esle.py --adet 2000  (daha fazlası)
#           python 6_soz_esle.py --hepsi
#           python 6_soz_esle.py --sarki 123456 --ayrinti   (tek şarkıyı ayrıntılı incele)
# İlk çalıştırmada Whisper modeli (~480 MB, "small") internetten bir kez indirilir.
# Yarıda kesersen (Ctrl+C) tekrar çalıştır; önbellekteki şarkılar atlanır.

import argparse
import json
import re
import time
import unicodedata
from collections import defaultdict

import pandas as pd
import requests
from tqdm import tqdm

from ayarlar import ANALIZ_CSV, ONIZLEME, PROJE, VERI

SOZ_ONBELLEK = VERI / "sozler"
TANIMA_ONBELLEK = VERI / "soz_tanima"
CIKTI = PROJE / "mobil" / "assets" / "veri" / "soz_ofset.json"
BASLIK = {"Lrclib-Client": "SesIzi/1.0 (universite veri madenciligi projesi)",
          "User-Agent": "SesIzi/1.0"}
ONIZLEME_SN = 30.0


# ------------------------------------------------------------------------
# Yazı temizleme (uygulamadaki normalize() ile aynı mantık)
# ------------------------------------------------------------------------
def normalize(s):
    s = (s or "").replace("I", "ı").replace("İ", "i").lower().replace("ı", "i")
    s = unicodedata.normalize("NFD", s)
    return "".join(c for c in s if unicodedata.category(c) != "Mn")


def kelimeler(s):
    return re.findall(r"[a-z0-9]+", normalize(s))


def sade_ad(s):
    s = re.sub(r"\s*[(\[].*?[)\]]", "", s or "")
    return re.sub(r"\s+-\s+.*$", "", s).strip()


def lrc_coz(lrc):
    satirlar = []
    for satir in (lrc or "").splitlines():
        etiketler = re.findall(r"\[(\d+):(\d+(?:\.\d+)?)\]", satir)
        if not etiketler:
            continue
        metin = re.sub(r"\[[^\]]*\]", "", satir).strip()
        for dk, sn in etiketler:
            satirlar.append((int(dk) * 60 + float(sn), metin))
    return sorted(satirlar)


# ------------------------------------------------------------------------
# 1) LRCLIB
# ------------------------------------------------------------------------
def lrclib_ara(params):
    for deneme in range(4):
        try:
            r = requests.get("https://lrclib.net/api/search", params=params, headers=BASLIK, timeout=20)
            if r.status_code == 429:          # çok hızlı istek: biraz bekle
                time.sleep(10 * (deneme + 1))
                continue
            return r.json() if r.ok else []
        except requests.RequestException:
            time.sleep(3)
    return None   # ağ hatası: önbelleğe yazma, sonra tekrar dene


def sozleri_bul(r):
    """LRCLIB'de en uygun kaydı seçer. Uygulamadaki puanlamanın aynısı + şarkı süresi kontrolü."""
    dosya = SOZ_ONBELLEK / f"{r.deezer_id}.json"
    if dosya.exists():
        return json.loads(dosya.read_text(encoding="utf-8"))

    ad = sade_ad(r.sarki)
    adaylar = lrclib_ara({"track_name": ad, "artist_name": r.sanatci})
    if adaylar == []:
        adaylar = lrclib_ara({"q": f"{r.sanatci} {ad}"})
    if adaylar is None:
        return None
    time.sleep(0.7)   # LRCLIB'e kibar davran (dakikada ~60 istek)

    sanatci = normalize(r.sanatci)
    sure = float(r.sure_sn) if pd.notna(getattr(r, "sure_sn", None)) else None

    def puan(a):
        an = normalize(a.get("artistName"))
        p = 4 if an and (sanatci in an or an in sanatci) else 0
        p += 2 if normalize(a.get("trackName")) == normalize(ad) else 0
        p += 1 if a.get("syncedLyrics") else 0
        p -= 10 if a.get("instrumental") else 0
        if sure and a.get("duration") and abs(a["duration"] - sure) <= 4:
            p += 2   # aynı kayıt (aynı süre) -> zaman damgaları önizlemeyle uyumlu
        return p

    uygun = [a for a in adaylar if a.get("syncedLyrics") or a.get("plainLyrics")]
    uygun.sort(key=puan, reverse=True)
    sonuc = {"bulundu": False}
    if uygun and puan(uygun[0]) >= 4:
        a = uygun[0]
        sonuc = {"bulundu": True, "lrclib_id": a["id"], "ad": a.get("trackName"),
                 "sanatci": a.get("artistName"), "sure": a.get("duration"),
                 "senkron": a.get("syncedLyrics")}
    SOZ_ONBELLEK.mkdir(parents=True, exist_ok=True)
    dosya.write_text(json.dumps(sonuc, ensure_ascii=False), encoding="utf-8")
    return sonuc


# ------------------------------------------------------------------------
# 2) Whisper ile önizlemedeki kelimeler
# ------------------------------------------------------------------------
_model = None


def model_yukle(ad):
    global _model
    if _model is None:
        try:
            from faster_whisper import WhisperModel
        except ImportError as e:
            raise RuntimeError("faster-whisper kurulamamış ya da bu Python sürümünde çalışmıyor "
                               f"(pip install faster-whisper). Ayrıntı: {e}") from e
        import os
        try:
            _model = WhisperModel(ad, device="cuda", compute_type="float16")
            print("Whisper ekran kartında (GPU) çalışıyor.")
        except Exception:
            _model = WhisperModel(ad, device="cpu", compute_type="int8", cpu_threads=os.cpu_count() or 4)
            print("Whisper işlemcide (CPU) çalışıyor; şarkı başına birkaç saniye sürebilir.")
    return _model


def kelimeleri_tani(deezer_id, model_adi):
    dosya = TANIMA_ONBELLEK / f"{deezer_id}_{model_adi}.json"
    if dosya.exists():
        return json.loads(dosya.read_text(encoding="utf-8"))
    mp3 = ONIZLEME / f"{deezer_id}.mp3"
    if not mp3.exists():
        return None
    model = model_yukle(model_adi)
    # MP3'ü librosa ile açıp 16 kHz ses dizisi olarak veriyoruz: faster-whisper'ın kendi
    # okuyucusu (PyAV) bazı sürümlerde "metadata_errors" hatası veriyor.
    import librosa
    ses, _ = librosa.load(str(mp3), sr=16000, mono=True)

    def tani(isin):
        parcalar, _ = model.transcribe(
            ses, language="tr", word_timestamps=True, beam_size=isin,
            condition_on_previous_text=False,   # şarkıda kendini tekrar eden "halüsinasyonları" azaltır
            vad_filter=False,                   # VAD müziği konuşma saymayıp vokali kesebiliyor
        )
        sonuc = []
        for p in parcalar:
            for k in p.words or []:
                for w in kelimeler(k.word):
                    sonuc.append([w, round(k.start, 2), round(k.end, 2), round(k.probability, 2)])
        return sonuc

    # beam_size=1 (açgözlü arama) ~2 kat hızlı. faster-whisper bazı parçalarda kelime zamanlarını
    # hizalarken çöküyor (IndexError, kütüphane hatası): o zaman bir kez daha dene, olmazsa boş geç.
    try:
        sonuc = tani(1)
    except Exception:
        try:
            sonuc = tani(5)
        except Exception:
            sonuc = []
    TANIMA_ONBELLEK.mkdir(parents=True, exist_ok=True)
    dosya.write_text(json.dumps(sonuc, ensure_ascii=False), encoding="utf-8")
    return sonuc


# ------------------------------------------------------------------------
# 3) Eşleme: kelime oylaması
# ------------------------------------------------------------------------
def soz_kelimeleri(satirlar):
    """Her söz kelimesine tam şarkıdaki tahmini zamanını verir.
    Satırın başlangıcı kesin, satır içindeki kelimeler karakter sırasına göre yayılır."""
    sonuc = []
    for i, (t, metin) in enumerate(satirlar):
        ks = kelimeler(metin)
        if not ks:
            continue
        sonraki = satirlar[i + 1][0] if i + 1 < len(satirlar) else t + 4
        toplam = sum(len(k) + 1 for k in ks)
        sure = min(max(sonraki - t, 0.5), 0.09 * toplam + 1.0)   # uzun sessizliği satıra katma
        konum = 0
        for j, k in enumerate(ks):
            sonuc.append((k, t + sure * konum / toplam, j == 0))
            konum += len(k) + 1
    return sonuc


def esle(satirlar, tanima, ayrinti=False):
    """Önizlemenin tam şarkıdaki başlangıç saniyesini bulur.
    Döndürür: (ofset, guven 0-2, eslesen_kelime, ayrinti_metni)"""
    from rapidfuzz import fuzz

    sk = soz_kelimeleri(satirlar)
    if not sk or not tanima:
        return None, 0, 0, "söz ya da tanınan kelime yok"

    # Seyrek kelime daha değerli: "sen", "ben" her satırda var, "kaldırım" bir kez geçer
    sayim = defaultdict(int)
    for k, _, _ in sk:
        sayim[k] += 1
    son_t = satirlar[-1][0] + 5

    oylar = []   # (ofset, ağırlık, tanınan kelime, söz kelimesi)
    for w, bas, _, olasilik in tanima:
        if len(w) < 3:
            continue
        for k, t_soz, satir_basi in sk:
            if len(k) < 3 or abs(len(k) - len(w)) > 3:
                continue
            benzerlik = 100 if k == w else fuzz.ratio(k, w)
            if benzerlik < 75:
                continue
            ofset = t_soz - bas
            if ofset < -2 or ofset > son_t:
                continue
            a = (benzerlik / 100) ** 2 * min(len(w), 8) / 4 / sayim[k] ** 0.7
            a *= 0.5 + olasilik / 2
            a *= 1.4 if satir_basi else 1.0     # satır başı zamanı kesin bilinir
            oylar.append((ofset, a, w, k))
    if not oylar:
        return None, 0, 0, "eşleşen kelime yok"

    # Oyları 0.25 sn'lik adımlarda ±1.5 sn pencereyle topla
    en_iyi = (None, 0.0)
    puanlar = []
    o_min = max(-2.0, min(o for o, *_ in oylar))
    o_max = max(o for o, *_ in oylar)
    s = o_min
    while s <= o_max:
        p = sum(a * (1 - abs(o - s) / 1.5) for o, a, *_ in oylar if abs(o - s) < 1.5)
        puanlar.append((s, p))
        if p > en_iyi[1]:
            en_iyi = (s, p)
        s += 0.25
    s0, p0 = en_iyi

    # Rakip: başka bir noktada yüksek puan. Ama nakarat tekrarlanıyorsa iki nokta aynı sözleri
    # gösterir; o zaman hangisini seçtiğimizin önemi yok, rakip sayma.
    def pencere(bas):
        return " ".join(m for t, m in satirlar if bas - 1 <= t < bas + ONIZLEME_SN)

    kendi = normalize(pencere(s0))
    ikinci = 0.0
    for s, p in sorted(puanlar, key=lambda x: -x[1]):
        if p <= ikinci or abs(s - s0) <= 4:
            continue
        if fuzz.ratio(kendi, normalize(pencere(s))) >= 85:
            continue
        ikinci = p
        break

    # İnce ayar: kazanan noktaya yakın oyların ağırlıklı ortancası
    yakin = sorted((o, a) for o, a, *_ in oylar if abs(o - s0) < 1.5)
    yari, birikim, ofset = sum(a for _, a in yakin) / 2, 0.0, s0
    for o, a in yakin:
        birikim += a
        if birikim >= yari:
            ofset = o
            break

    # Aynı tanınan kelime birden çok söz kelimesine oy vermiş olabilir; tekil say
    eslesen = len({(w, round(o, 1)) for o, a, w, k in oylar if abs(o - s0) < 1.5})
    oran = p0 / (ikinci + 1e-9)
    if eslesen >= 6 and oran >= 1.8:
        guven = 2
    elif eslesen >= 4 and oran >= 1.3:
        guven = 1
    else:
        guven = 0

    metin = ""
    if ayrinti:
        ornek = sorted({(w, k) for o, a, w, k in oylar if abs(o - s0) < 1.5})[:15]
        metin = (f"en iyi ofset {ofset:.2f} sn (puan {p0:.2f}, rakip {ikinci:.2f}, oran {oran:.2f}), "
                 f"eşleşen kelime {eslesen}\n  örnek: " + ", ".join(f"{w}≈{k}" for w, k in ornek))
    return max(0.0, round(ofset, 2)), guven, eslesen, metin


# ------------------------------------------------------------------------
# Ana akış
# ------------------------------------------------------------------------
def main():
    ap = argparse.ArgumentParser(description="Şarkı sözlerini önizlemeyle ses tanıma ile eşler")
    ap.add_argument("--adet", type=int, default=500, help="en popüler kaç şarkı (varsayılan 500)")
    ap.add_argument("--hepsi", action="store_true", help="tüm şarkılar")
    ap.add_argument("--sarki", type=int, help="tek bir deezer_id")
    ap.add_argument("--model", default="small", help="tiny / base / small / medium (büyük = daha doğru, daha yavaş)")
    ap.add_argument("--ayrinti", action="store_true", help="eşleşen kelimeleri yazdır")
    arg = ap.parse_args()

    veri = pd.read_csv(ANALIZ_CSV)
    if arg.sarki:
        veri = veri[veri.deezer_id == arg.sarki]
    else:
        veri = veri.sort_values("populerlik", ascending=False)
        if not arg.hepsi:
            veri = veri.head(arg.adet)

    sonuclar = json.loads(CIKTI.read_text(encoding="utf-8")) if CIKTI.exists() else {}
    say = defaultdict(int)

    def kaydet():
        CIKTI.parent.mkdir(parents=True, exist_ok=True)
        CIKTI.write_text(json.dumps(sonuclar, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")

    try:
        from concurrent.futures import ThreadPoolExecutor
        satirlar_listesi = list(veri.itertuples())
        # Sözler (internet) arka planda sırayla önceden çekilir; bu sırada ses tanıma çalışır
        arka = ThreadPoolExecutor(max_workers=1)
        gelecek = [arka.submit(sozleri_bul, r) for r in satirlar_listesi]
        for i, r in enumerate(tqdm(satirlar_listesi, desc="Sözler eşleniyor")):
          try:
              soz = gelecek[i].result()
              if soz is None:
                  say["ağ hatası"] += 1
                  continue
              if not soz["bulundu"]:
                  say["söz bulunamadı"] += 1
                  continue
              kayit = {"l": soz["lrclib_id"]}       # uygulama aynı söz kaydını kullansın
              satirlar = [(t, m) for t, m in lrc_coz(soz.get("senkron")) if m]
              if len(satirlar) < 3:
                  say["zaman damgasız söz"] += 1
                  sonuclar[str(r.deezer_id)] = kayit
                  continue
              tanima = kelimeleri_tani(r.deezer_id, arg.model)
              if tanima is None:
                  say["mp3 yok"] += 1
                  sonuclar[str(r.deezer_id)] = kayit
                  continue
              ofset, guven, eslesen, metin = esle(satirlar, tanima, arg.ayrinti)
              if arg.ayrinti:
                  tqdm.write(f"{r.sanatci} - {r.sarki}: {len(tanima)} kelime tanındı; {metin}")
              if guven > 0:
                  kayit.update({"o": ofset, "g": guven})
                  say["eşlendi (yüksek güven)" if guven == 2 else "eşlendi (orta güven)"] += 1
              else:
                  say["eşlenemedi (vokal az / tanınamadı)"] += 1
              sonuclar[str(r.deezer_id)] = kayit
              if i % 20 == 0:
                  kaydet()
          except Exception as e:                 # tek bir şarkı yüzünden bütün iş durmasın
              say["hata (atlandı)"] += 1
              tqdm.write(f"Atlandı: {r.sanatci} - {r.sarki}: {type(e).__name__}: {e}")
    except KeyboardInterrupt:
        print("\nDurduruldu; şimdiye kadarki sonuçlar kaydediliyor.")
    finally:
        try:
            arka.shutdown(wait=False, cancel_futures=True)
        except Exception:
            pass
        kaydet()

    print("\nÖzet:")
    for k, v in sorted(say.items(), key=lambda x: -x[1]):
        print(f"  {k:40s} {v}")
    print(f"\n{CIKTI} yazıldı ({len(sonuclar)} şarkı, "
          f"{sum('o' in v for v in sonuclar.values())} tanesinde kesin ofset).")
    print("Uygulamayı yenile: mobil klasöründe  npx.cmd expo start -c")


if __name__ == "__main__":
    import sys
    import traceback
    HATA = VERI / "soz_esle_hata.txt"
    try:
        main()
        HATA.unlink(missing_ok=True)
    except Exception:
        ayrinti = f"Python {sys.version}\n{sys.executable}\n\n{traceback.format_exc()}"
        HATA.write_text(ayrinti, encoding="utf-8")
        print("\n" + ayrinti)
        print(f"HATA: ayrıntı {HATA} dosyasına yazıldı.")
        sys.exit(1)
