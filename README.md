# Titan Panel (mobil kontrol paneli)

Titan Kılıf Shop botunuzun Android uygulaması. Bot bilgisayarınızda çalışır, uygulama telefonunuzdan ona bağlanır.

## Hızlı özet
1. Bot dosyasını (sunucu_bot_guncel.py) botun çalıştığı bilgisayarda çalıştırın: `pip install flask`
2. Bilgisayara ve telefona **Tailscale** kurun (ücretsiz), aynı hesapla girin.
3. Bu klasörü GitHub'a yükleyin → **Actions** sekmesi APK'yı otomatik üretir.
4. APK'yı telefona kurun, uygulamada Tailscale IP + API anahtarını girin.

Ayrıntılı anlatım sohbet cevabındadır. Sorun olursa Actions'taki kırmızı çarpıya tıklayıp hata satırını bana gönderin.

## Klasör yapısı
- `www/` : uygulamanın kendisi (index.html, style.css, app.js)
- `capacitor.config.json` : uygulama adı ve ağ izinleri
- `package.json` : Capacitor paketleri
- `.github/workflows/build-apk.yml` : GitHub'ın APK'yı otomatik derlemesini sağlar

## Bu repoya ASLA yüklemeyin
Bot dosyası (sunucu_bot_guncel.py), şifreler, token, api_anahtari.txt.
