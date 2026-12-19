# 📱 Ses İzi — Mobil Uygulama (React Native / Expo)

Web'deki Streamlit uygulamasının telefon sürümü. Görünüm web ile aynı (koyu mor arka plan, pembe-mor-mavi renkler, kartlar). Alt çubukta 4 sekme var; Hisset sekmesi webdekinin genişletilmiş hali:

| Sekme | Ne var? |
|---|---|
| 🎧 **Keşfet** | Şarkı ara/seç, 30 sn önizlemeyi dinle, tempo/parlaklık/bas/nota kartları, radar grafik, **şarkı sözleri** (LRCLIB'den canlı, kaydırılabilir kutu), web'deki gibi kart kart en benzer şarkılar ("%87 benzer"). Bir öneriye dokununca o şarkı seçilir → keşif zinciri. Sağ üstteki ayar düğmesinden öneri sayısı, "aynı tür", "aynı sanatçıyı önerme". |
| 🗺️ **Harita** | Tüm şarkılar PCA haritasında. Kategori / K-Means kümesine göre renk, lejanta dokununca o grup öne çıkar, noktaya dokununca şarkı kartı açılır (dinle / seç). Altta her kümenin tür dağılımı ve ARI. |
| 📊 **Kategoriler** | Seçilen özelliğe göre türlerin kutu grafiği (seçili şarkının değeri kesikli çizgi), türlerin ses parmak izi ısı haritası. |
| 🌈 **Hisset** | En üstte 6 renkli mod kartı (seçili kartta dalga akar): **🌈 Gör** (web'deki görsel müzik kartının aynısı: Bas/Vokal-Orta/Tiz göstergeleri, parlayan dalgalar, vuruşta ışık + titreşim, ruh hali, o an söylenen söz; sözler kaymışsa o an söylenen satıra dokunarak düzeltilir), **📳 Titreşim**, **✋ Dokun**, **🎯 Ritim**, **🎤 Ortam** (mikrofonla çevredeki müziği hissetme, tam ekran) ve **💡 Işık** (tam ekran ışık modu). Titreşim / Dokun / Ritim: **Dinle** (her enstrüman ayrı titreşim deseniyle + renk/daire sahnesi + canlı müzik altyazısı + yaklaşan vuruşlar şeridi), **Dokunarak hisset** (Canlı: şarkı çalarken parmağın yüksekliği frekansı seçer, aşağıda bas/davul, yukarıda vokal/zil; titreşim o an çalan sesin o frekanstaki gücünü eş zamanlı takip eder. Keşfet: şarkının tüm ses haritası parmakla okunur) ve **Ritim** (vuruşlara dokunma oyunu + titreşimin faydasını ölçen deney tablosu). Ayrıntılar aşağıda. |

## Nasıl çalışıyor?

Telefon librosa çalıştıramaz, bu yüzden ağır işi bilgisayar yapar:

```
1_temizle → 2_onizleme_indir → 3_ozellik_cikar → 4_analiz → 5_mobil_veri → (6_soz_esle, isteğe bağlı)  (bilgisayar, Python)
                                                                  │
                                    mobil/assets/veri/*.json  ◄───┘   (uygulamaya gömülür)
```

`5_mobil_veri.py` üç dosya üretir:
- `sarkilar.json`: şarkı bilgileri + her şarkının 33 boyutlu **standartlaştırılmış, birim uzunluğa getirilmiş** vektörü. Telefon kosinüs benzerliğini bu vektörlerin iç çarpımıyla anında hesaplar (web'dekiyle aynı sonuç).
- `istatistik.json`: kutu grafiği değerleri, z-skoru ısı haritası, küme × tür tablosu, ARI.
- `hisset.bin` + `hisset_duzen.json`: her şarkının katmanlı ses analizi (aşağıda). Şarkı başına 4.8 KB'lık sabit boyutlu kayıt; uygulama sadece seçilen şarkının kaydını okur.

Uygulama **offline** açılır; sadece şarkı çalarken Deezer API'den güncel önizleme linkini alır ve kapak resimlerini indirir (internet gerekir). mp3'ler telefona kopyalanmaz.

## 🌈 Hisset: işitme engelliler için tasarım

### Dayandığı çalışmalar
- **Nanayakkara vd., CHI 2009 – Haptic Chair:** müzikle titreşen sandalye + müzik özelliklerini gösteren görsel ekran. 43 işitme engelli katılımcının tamamı sandalyeyi ya da sandalye+görseli tercih etti.
- **Karam, Russo, Fels, 2008-2009 – Model Human Cochlea / Emoti-Chair:** sesi frekans bantlarına ayırıp vücudun farklı yerlerinde ayrı kanallar olarak hissettirme; bas aşağıda, tiz yukarıda.
- **Not Impossible Labs & Avnet, 2018 – Music: Not Impossible:** her enstrümanı ayrı titreşim motoruna bağlayan giyilebilir sistem (bas davul → ayak bilekleri).
- **Schmitz, Holloway, Cho (UCL) – titreşimle müzikal duygu algısı:** 16 ileri derecede işitme engelli katılımcı. Öneriler: renk eklemek, kişiselleştirme, desenlerin anlamını öğreten rehber.
- **Apple Music Haptics (iOS 18, 2024):** ticari örnek; sadece iPhone'da. Bizim uygulama Android'de de çalışır.
- Fizyoloji: ten titreşime en çok ~250 Hz civarında duyarlı, perdeyi kulağa göre ~5 kat kaba ayırt eder. Bu yüzden **perde görselle (renk, konum), ritim ve enerji titreşimle** verildi.

### Yöntem (hisset_analiz.py)
1. **HPSS** (harmonik-perküsif ayrıştırma) ile şarkı sürekli notalar ve ani vuruşlar olarak ikiye ayrılır.
2. Perküsif katmanın **40-150 Hz** bandındaki ani yükselişler → **bas davul**, **2-10 kHz** bandındakiler → **trampet/zil**. Vuruş sayılması için yükselişin hem yeterince güçlü olması hem de (tiz için) perküsif katmanın baskın olması gerekir; böylece melodi/bas notalarının başlangıçları vuruş sanılmaz.
3. Harmonik katmanın **40-250 Hz** enerjisi → **bas hattı**, **300-3000 Hz** enerjisi → **melodi/vokal** eğrisi.
4. **32 bantlı mel spektrogram** (30 Hz - 8 kHz, 0.2 sn çözünürlük, son 50 dB) → "Dokunarak oku" haritası.
5. **Krumhansl-Schmuckler** ton profilleri → ton ve majör/minör.
6. **Duygu:** Russell'ın duygu modeli: uyarılma (enerji + tempo + vuruş yoğunluğu, tüm şarkılar içindeki sıra) × değerlik (majör/minör) → Enerjik / Güçlü / Huzurlu / Hüzünlü.
7. **Müzik altyazısı:** katman eğrilerinin değişiminden olaylar: davul girdi/çekildi, bas girdi/çekildi, doruk (nakarat gibi), sakinleşti, yükseliyor.

Doğrulama: bilinen yapıda sentezlenmiş bir test şarkısında (100 BPM, La minör, 8. sn'de davul giriyor, 16-24 sn nakarat) 13 bas davulun 13'ü, 13 trampetin 13'ü doğru zamanda bulundu, davulsuz girişte yanlış vuruş çıkmadı; ton, tempo ve bölümler doğru tespit edildi.

### Titreşim dili
| Katman | His | Telefonda |
|---|---|---|
| 🥁 Bas davul | uzun, güçlü "GÜM" | 45-120 ms (vuruşun gücüyle orantılı) |
| 👏 Trampet / zil | kısa, keskin "tık" | 10-22 ms |
| 🎸 Bas hattı | hafif, sürekli "vızz" | bas yoğunken 150 ms'de bir kısa nabız |
| ✋ Dokunarak hisset | parmağın seçtiği frekansta o an çalan ses kadar; bas bölgesinde bas davullar, tiz bölgesinde ziller ayrıca vurgulanır | yoğunlukla orantılı 6-60 ms |

Öncelik: bas davul > trampet > bas hattı (bir titreşim diğerini kesmez). "Titreşim dilini öğren" düğmesi bu desenleri sırayla tanıtır.

### Kişiselleştirme ve erişim kolaylıkları
- **Kişisel hissetme eşiği testi:** Güçlüden zayıfa titreşimler gönderilir (Android: 90 → 5 ms, iPhone: güçlü → çok yumuşak darbe); kullanıcı "hissettim / hissetmedim" der. Hissedilen en zayıf seviye telefonda saklanır ve uygulamadaki hiçbir titreşim bunun altına inmez. Dokunma hassasiyeti kişiden kişiye çok değiştiği için (Schmitz vd. önerisi: kişiselleştirme).
- **Titreşim dilini öğren:** Bas davul, trampet/zil, bas hattı ve "hepsi birlikte" desenleri ayrı ayrı, istendiği kadar tekrar çalınabilir.
- **Tam ekran ışık modu:** Bütün ekran müziğin rengi (frekans) ve parlaklığıyla (ses yüksekliği) değişir, bas davullarda beyaz çakma olur; istenirse kamera flaşı da yanar. Işığa duyarlı epilepsi riskine karşı çakmalar saniyede en fazla 3 ile sınırlıdır (WCAG "üç çakma" ölçütü) ve başlamadan önce uyarı gösterilir. Ekran bu modda kararmaz.
- **Daha güçlü hissetmek için ipuçları:** göğüs kemiğine yaslama, sert/ahşap yüzeye koyma, avuç içiyle kavrama, kalın kılıfı çıkarma, güç tasarrufunu kapatma.

### 🎤 Ortamı hisset (mikrofon modu)
İşitme engelli biri müziğe en çok düğünde, kafede, konserde, törende maruz kalır ve ne çaldığını bilemez. Bu mod çevredeki müziği telefonun mikrofonuyla **canlı** dinler:
- Mikrofon sesi ~20 ms'lik karelerde FFT ile frekanslara ayrılır; Bas (40-250 Hz), Vokal/Orta (250-4000 Hz), Tiz (4000 Hz +) bantları Hisset kartındaki göstergeler ve dalgalarla gösterilir. Her bant kendi gürültü tabanına göre ölçeklenir, böylece gürültülü ortamda da çalışır.
- **Vuruş:** bas bandındaki ani enerji artışı (spektral akı; Bello vd., 2005). Eşik son 1 saniyenin ortalaması + 1.4 standart sapma olarak kendini ayarlar. Her vuruşta telefon titrer, istenirse ekran parlar (saniyede en fazla 3 parlama).
- **Tempo:** vuruş aralıklarının histogramı, 70-160 BPM aralığına katlanır.
- **Altyazılar:** "Müzik başladı / sustu", "Ritim yakalandı ~120 BPM", "Ritim hızlandı", "Ses yükseliyor", "Ortam çok gürültülü".
- **Sözler:** çalan şarkı katalogdaysa ve kullanıcı ne olduğunu biliyorsa (yanındaki birine sorarak), seçer; "Şarkı şimdi başladı" ya da o an söylenen satıra dokunarak zamanlar, sözler ekranda akar. Şarkıyı sesinden otomatik tanımak ve sözleri canlı yazıya dökmek konuşma tanıma gerektirir; Expo Go'da yapılamaz, APK ile ileride eklenebilir.
- **Gizlilik:** ses kaydedilmez, dosyaya yazılmaz, hiçbir yere gönderilmez; telefonda anlık işlenip atılır.
- Test: 100 BPM'lik sentetik şarkı + pembe gürültü ile (farklı gürültü/ses oranlarında) vuruş aralıkları 0.30/0.60 sn, tempo 99-101 BPM bulundu; sessizlikte yanlış vuruş yok.

### Şarkı sözleri
- Sözler uygulama çalışırken **LRCLIB**'den (ücretsiz, açık, topluluk tarafından oluşturulan söz veritabanı; anahtar gerektirmez) şarkı adı ve sanatçıya göre alınır. Zaman damgalı (LRC) sözler varsa karaoke gibi akar: o an söylenen satır büyük, öncesi ve sonrası soluk. Işık modunda da o anki satır ekranın ortasında gösterilir.
- **Ses tanıma ile eşleme (6_soz_esle.py):** LRCLIB zamanları tam şarkıya göredir, Deezer önizlemesinin şarkının neresinden alındığı bilinmez. Bilgisayarda çalışan bu adım her önizlemeyi **Whisper** (faster-whisper, Türkçe, kelime zaman damgalı) ile dinler. Tanınan her kelime, söz satırlarındaki benzer kelimelerle (rapidfuzz, benzerlik ≥ %75) eşlenir; her eşleşme "önizleme şarkının X. saniyesinden başlıyor" diye bir oy verir. Seyrek kelimeler (her satırda geçen "sen, ben" yerine) ve satır başları daha ağır oy verir. Oyların biriktiği nokta ofset olur; Whisper şarkıda bazı kelimeleri yanlış duysa bile doğru duyduklarının oyları aynı noktada toplanır. Güven, eşleşen kelime sayısı ve en iyi noktanın, sözleri farklı olan en güçlü rakip noktaya oranıyla belirlenir (nakarat tekrarındaki aynı sözlü noktalar rakip sayılmaz, çünkü ekranda aynı satırlar görünür). Sonuç `mobil/assets/veri/soz_ofset.json`'a yazılır; uygulama aynı LRCLIB kaydını (`/api/get/<id>`) çeker. Gürültülü yapay transkriptlerle 40 denemede 37'si güvenli eşlendi; bunların çoğunda ekranda görünen satır %97–100 doğruydu, nakaratın birebir tekrarlandığı iki durumda %72–78. Vokali olmayan önizlemeler "eşlenemedi" olarak ayrılır. **Gerçek veri sonucu:** 5.498 şarkının 4.310'unda (%78) söz bulundu, 4.096'sında zaman damgalı söz var; bunların 3.022'sinde (%74) önizlemenin yeri ses tanımayla bulundu (2.352 yüksek, 670 orta güven). Eşlenemeyen şarkılarda uygulama yanlış satır göstermez; kullanıcı o an söylenen satıra bir kez dokunarak eşler.
- **Yedek (tahmini) eşleme:** Şarkı soz_ofset.json'da yoksa LRCLIB zamanları tam şarkıya göredir, Deezer önizlemesinin şarkının neresinden alındığı ise bilinmez. Bu yüzden önizlemenin melodi/vokal katmanındaki girişler (0.3 sn içindeki enerji artışları, z-puanı) ile söz satırlarının başlangıçları karşılaştırılır; 0.1 sn adımlarla denenen her başlangıç noktası için satır başlarındaki giriş puanları toplanır ve en yüksek puanlı nokta seçilir. En iyi ve ondan en az 5 sn uzak ikinci aday arasındaki farka göre güven (düşük/orta/yüksek) gösterilir. Kullanıcı ◀ ▶ ile 1'er saniye kaydırabilir ya da "Tüm sözleri göster" listesinde o an söylenen satıra dokunarak eşlemeyi tek hamlede düzeltebilir.
- Zaman damgası olmayan şarkılarda sözlerin tamamı metin olarak gösterilir.

### Ritim deneyi (rapor için önerilen kullanım)
Hedef katman seçilir (🥁 bas davul, 👏 trampet/zil ya da 🎵 genel ritim); karşılaştırma tablosu seçili hedefe göre gösterilir. Aynı kişi aynı şarkıyı üç koşulda oynar: **görsel + titreşim**, **sadece titreşim**, **sadece görsel**. Uygulama her denemede isabet oranını (±200 ms), ortalama sapmayı ve tutarlılığı (standart sapma) kaydeder ve koşullara göre ortalamasını gösterir; "Paylaş (CSV)" ile veriler dışa aktarılır. İşiten katılımcılarla kulaklar tıkalı (ya da ses kapalı) yapılan küçük bir pilot bile titreşimin ritmi takip etmeye katkısını sayıyla gösterir.

## ⚠️ Sınırlılıklar
- **Sadece 30 saniyelik önizlemeler:** Telif hakları nedeniyle tam şarkılar indirilemez ve analiz edilemez; tüm analiz Deezer'ın yasal olarak sunduğu 30 sn önizlemeler üzerinden yapılır. Bu yüzden şarkının tamamının yapısı (giriş, nakarat sayısı, bitiş) değil, önizlemeye denk gelen bölümü analiz edilir.
- **HPSS'nin sınırları:** Vurmalı/melodik ayrım frekans ve zaman örüntüsüne dayanır; bazı gitar vuruşları davul, bazı vokal hecelerinin başlangıçları vuruş sanılabilir.
- **Telefonun tek titreşim motoru:** Melodi ve perde titreşimle aktarılamaz; bunlar görsel kanaldan (renk, konum, altyazı) verilir.
- **Söz eşlemesi:** Ses tanıma ile eşlenen şarkılarda sözler doğru yere oturur; ama Whisper şarkı söyleyen sesi konuşmadan daha zor tanır (vokal enstrümanlarla karışık), bu yüzden bazı şarkılar eşlenemez ve yedek tahmine düşer. Tahmini eşleme kayabilir (elle düzeltme mümkündür). Vokali enstrümanlardan ayırmak (Demucs) tanımayı iyileştirebilir. Sözler topluluk veritabanından gelir; ticari bir uygulamada lisanslı bir söz sağlayıcısı (ör. Musixmatch) gerekir.
- **Gerçek kullanıcı testi henüz yapılmadı:** Algılama doğruluğu sentetik bir test şarkısıyla doğrulandı; işitme engelli kullanıcılarla çalışma gelecek adım.

## 🔭 Gelecek çalışmalar (proje ilerletilirse)
- **Akıllı saat desteği:** Bilekte sürekli titreşim (Apple Watch / Wear OS). Telefon görsel ve dokunma için kullanılırken saat ritmi bilekte verir; iki ayrı titreşim noktası Model Human Cochlea'daki çok kanallı hissi yaklaştırır. Expo Go ile yapılamaz; özel bir yerel (native) derleme ve saat uygulaması gerekir.
- **Şarkı sözleri ve Türk İşaret Dili (TİD):** Sözler işitme engelliler için şarkının merkezî unsurlarından biri. Otomatik işaret dili avatarı yerine, TİD tercümanları ve sağır topluluğuyla birlikte hazırlanmış insan yapımı içerik (TİD şarkı videoları, tam söz metni) uygulamaya bağlanmalı. 30 saniyelik önizlemelerin şarkının hangi bölümü olduğu bilinmediği için sözlerin müzikle eşlenmesi konuşma tanıma ile çözüldü (6_soz_esle.py); kapsamı tüm şarkılara genişletmek ve vokal ayırma ile doğruluğu artırmak sonraki adım.
- **Daha temiz kaynak ayırma:** HPSS yerine Demucs (Meta'nın açık kaynaklı yapay zekâ modeli; şarkıyı davul, bas, vokal ve diğer enstrümanlar olarak dört kanala ayırır) gibi derin öğrenme tabanlı yöntemlerin kullanılması. Ekran kartı olmayan bir bilgisayarda şarkı başına 10-30 sn sürdüğü için önce popüler şarkılarla başlanabilir.
- **Kullanıcı çalışması:** Bir işitme engelliler derneğiyle (ör. Türkiye İşitme Engelliler Federasyonu) iş birliği yapılarak ritim deneyinin ve duygu tanımanın gerçek kullanıcılarla ölçülmesi.
- **Giyilebilir titreşim:** Bluetooth ile bağlanan titreşim bileklikleri/yelekleri (ör. bas davul bilekte, bas göğüste) ile çok noktalı his.

## Kurulum (Windows)

**Gerekenler:** Node.js LTS (https://nodejs.org), telefonda **Expo Go** uygulaması (App Store / Google Play'den güncel sürüm).

1. Önce Python adımlarını sırayla çalıştır (README'deki 1-4), sonra:
   ```powershell
   python 5_mobil_veri.py
   pip install faster-whisper rapidfuzz   # isteğe bağlı: sözleri ses tanıma ile eşleme
   python 6_soz_esle.py                    # en popüler 500 şarkı; --adet 2000 ya da --hepsi
   ```
   Bu, `mobil/assets/veri/` içindeki **DEMO** dosyaları gerçek verinle değiştirir. (İlk çalıştırmada Hisset serileri için 10-20 dk sürebilir; sonra önbellekten gelir.)

   > Pakette gelen demo dosyalar sentetik test sesleriyle üretildi, sadece uygulamanın açıldığını görmen için. Keşfet ekranındaki sarı "DEMO verisi" uyarısı, gerçek veriyi ürettiğinde kaybolur. Rapora demo sonuçlarını koyma.

2. Mobil klasöre geç ve kütüphaneleri kur (bir kez):
   ```powershell
   cd mobil
   npm install
   ```

3. Uygulamayı başlat:
   ```powershell
   npx expo start
   ```
   Terminalde çıkan QR kodu **Android'de Expo Go ile**, **iPhone'da Kamera ile** okut. Bilgisayar ve telefon aynı Wi-Fi'de olmalı. Okul/yurt ağında bağlanmazsa:
   ```powershell
   npx expo start --tunnel
   ```

## APK almak (isteğe bağlı, Expo Go olmadan kurulabilen dosya)

Ücretsiz bir Expo hesabıyla bulutta derlenir:
```powershell
cd mobil
npx eas-cli login
npx eas-cli build -p android --profile preview
```
Bitince verilen linkten `.apk` indirilip Android telefona kurulur. (iPhone için kurulabilir dosya Apple geliştirici hesabı ister; sunumda Expo Go yeterli.)

## Kod yapısı

```
mobil/
├── App.tsx                     # arka plan, alt sekme çubuğu (4 sekme)
├── app.json / eas.json         # uygulama adı, ikon, derleme ayarları
├── assets/veri/*.json          # 5_mobil_veri.py çıktısı
└── src/
    ├── veri.ts                 # JSON okuma, öneri (kosinüs) hesabı, Türkçe arama
    ├── durum.tsx               # seçili şarkı, ayarlar, tek ortak ses oynatıcı (Deezer)
    ├── tema.ts                 # renkler, kategori renkleri
    ├── bilesenler/             # Radar, SarkiSecici (arama), SeciliCubuk, ortak kartlar
    ├── bilesenler/ModSecici    # Hisset'in renkli mod kartları
    ├── ekranlar/               # Kesfet, Harita, Kategoriler, Hisset (+ HissetKart: Gör modu)
    ├── hisset/                 # Titreşim/Dokun/Ritim/Işık modları, ses analizi okuma, sözler
    └── ortam/                  # Ortamı hisset: mikrofon, FFT analizi, ekran
```

Kullanılan kütüphaneler: Expo SDK 58, expo-audio (ses), expo-haptics (titreşim), react-native-svg (grafikler), expo-image, expo-linear-gradient, @expo/vector-icons.

## Sık sorunlar

- **"Bu şarkının önizlemesi yok"**: Deezer bazı şarkılara önizleme vermiyor; web'deki `onizleme_yok` ile aynı durum.
- **Hisset'te "ses analizi pakette yok"**: o şarkının mp3'ü bilgisayarda indirilmemiş. 2. adımı tamamlayıp 5'i tekrar çalıştır.
- **Expo Go "SDK uyumsuz" diyor**: Expo Go'yu mağazadan güncelle.
- **iPhone'da ses gelmiyor**: ses seviyesini aç; uygulama sessiz moddayken de çalacak şekilde ayarlı.
