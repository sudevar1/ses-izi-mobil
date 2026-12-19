# Ses İzi - Türkçe Şarkı Öneri Uygulaması

Ses İzi, şarkıları sadece seslerine (tempo, frekans, tını) bakarak karşılaştıran bir öneri uygulaması. Projenin bir web sürümü (Streamlit) bir de mobil sürümü (React Native, Expo) var.

Veri Madenciliği dersi için dört kişi olarak hazırladık.
<img width="702" height="1600" alt="image" src="https://github.com/user-attachments/assets/98eeee6c-eb60-4baa-b532-fdb10ab27560" />
<img width="702" height="1600" alt="image" src="https://github.com/user-attachments/assets/74c5abb3-fbde-4449-aa0d-e73111cfb624" />
<img width="266" height="466" alt="image" src="https://github.com/user-attachments/assets/dbcf5c7b-4b04-4abd-af69-03c789d69969" />
<img width="702" height="1600" alt="image" src="https://github.com/user-attachments/assets/7eab75e0-d1f9-4441-a841-d348f5714b63" />




## Dosyalar

| Dosya | Ne yapar |
|---|---|
| `veri/sanatcilar.json`, `veri/sarkilar.json` | Veri seti (Deezer API) |
| `ayarlar.py` | Klasör yolları ve özellik listesi |
| `1_temizle.py` | Veriyi temizler |
| `2_onizleme_indir.py` | Deezer'dan 30 saniyelik önizlemeleri indirir |
| `3_ozellik_cikar.py` | librosa ile ses özelliklerini çıkarır |
| `4_analiz.py` | PCA ve K-Means kümeleme |
| `app.py` | Web arayüzü (Streamlit) |
| `5_mobil_veri.py` | Mobil uygulama için veri paketini hazırlar |
| `6_soz_esle.py` | İsteğe bağlı. Şarkı sözlerini Whisper ile önizlemeye eşler |
| `hisset_analiz.py` | Hisset bölümü için ses analizi (katmanlar, vuruşlar, spektrogram, ton, altyazı) |
| `mobil/` | Mobil uygulama, kurulumu `MOBIL_KURULUM.md` dosyasında |

## Kurulum (Windows, VS Code)

Proje klasörünü VS Code'da açıp terminale şunları yazın:

```powershell
py -3.13 -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
```

`activate` "running scripts is disabled" hatası verirse bir kez `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned` çalıştırıp tekrar deneyin.

Sonra adımları sırayla çalıştırın:

```powershell
python 1_temizle.py
python 2_onizleme_indir.py 20   # önce 20 şarkıyla deneme
python 2_onizleme_indir.py      # hepsi, 15-30 dk sürüyor
python 3_ozellik_cikar.py       # 15-30 dk sürüyor
python 4_analiz.py

streamlit run app.py            # web sürümü, http://localhost:8501
```

Mobil sürüm için:

```powershell
python 5_mobil_veri.py
cd mobil
npm install
npx expo start                  # QR kodu telefonda Expo Go ile okutun
```

İndirme ve özellik çıkarma adımları yarıda kesilirse aynı komutu tekrar çalıştırmak yeterli, kaldığı yerden devam ediyor. İndirilemeyen şarkılar `veri/indirme_durumu.csv` dosyasında görülebiliyor.

## Uygulamadaki bölümler

**Keşfet:** Bir şarkı seçip dinliyorsunuz, sesi ona en çok benzeyen şarkılar listeleniyor. Radar grafik iki şarkıyı karşılaştırıyor.

**Müzik Haritası:** Bütün şarkılar PCA ile iki boyutlu bir haritada. Kategoriye ya da ses kümesine göre renklendirilebiliyor.

**Kategoriler:** Türleri tempo, parlaklık, bas oranı gibi özelliklere göre kutu grafiği ve ısı haritasıyla karşılaştırıyor.

**Hisset:** İşitme engelli ve az duyan kullanıcılar için. Frekans renge, ses yüksekliği daire büyüklüğüne, ritim telefon titreşimine çevriliyor. Web sürümünde titreşim yalnızca Android'de Chrome ile çalışıyor; bunun için bilgisayar ve telefon aynı Wi-Fi'deyken terminalde çıkan Network URL adresi telefonda açılmalı.

## Yöntem

Veriyi temizlerken boşlukları düzelttik, tekrar eden kayıtları attık ve şüpheli sanatçı adlarını işaretledik. Her 30 saniyelik önizlemeden librosa ile 33 özellik çıkardık: tempo, RMS enerji, spektral merkez, bant genişliği, rolloff, sıfır geçiş oranı, bas oranı, dinamik, 13 MFCC ve 12 chroma ortalaması. Özellikleri StandardScaler ile ölçekledik.

Öneriler kosinüs benzerliğine göre yapılıyor. Kümelemede K-Means kullandık ve küme sayısını 3 ile 10 arasında silhouette skoruna göre seçtik. Kümelerin türlerle ne kadar örtüştüğünü Adjusted Rand Index ile ölçtük. Harita için PCA ile iki boyuta indirdik.

Mobil uygulamada ağır hesaplamalar (librosa, PCA, K-Means) bilgisayarda yapılıyor. Ölçeklenmiş özellik vektörleri uygulamanın içine konuyor ve benzerlik telefonda hesaplanıyor. Önizlemeler çalınırken Deezer'dan alınıyor.

Hisset bölümünde şarkıyı vurmalı ve melodik katmanlara ayırdık (HPSS), bas davul ve trampet vuruşlarını tespit ettik ve her katmana ayrı bir titreşim deseni verdik. Ayrıca dokunarak okunabilen bir spektrogram, şarkının tonu (Krumhansl-Schmuckler) ve otomatik müzik altyazısı var. Ayrıntılar `MOBIL_KURULUM.md` dosyasında.

## Ekip

-İrem Erguvan
-Sudenaz Var
-Asya İrem Karademir
-Defne Günce Taşdemir
