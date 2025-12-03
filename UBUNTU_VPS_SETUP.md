# 🐯 ParsSpeed - Ubuntu VPS Setup Guide

**Complete Installation Guide for Ubuntu VPS / Ubuntu VPS için Tam Kurulum Rehberi**

---

## 🇬🇧 English

### 📋 Prerequisites

- Ubuntu 20.04 LTS or newer
- Root or sudo access
- Minimum 1GB RAM
- At least 5GB free disk space
- Domain name (optional, can use IP address)

### ⚠️ Why VPS is Required?

Shared hosting cannot provide accurate upload speed tests because Apache/Nginx buffers incoming data. To get correct results, you need a VPS with proper buffering disabled.

| Platform | Upload Test Accuracy |
|----------|---------------------|
| Shared Hosting | ❌ Buffer issues |
| VPS (Nginx) | ✅ Accurate results |
| VPS (Apache) | ⚠️ Requires configuration |
| Localhost | ❌ No network test |

---

### 🚀 Installation Methods

#### Option 1: Automatic Installation (Recommended)

The easiest way to install ParsSpeed with optimized Nginx settings:

```bash
wget https://raw.githubusercontent.com/bootkitt/parsspeed/main/install.sh && chmod +x install.sh && ./install.sh
```

After running the script, upload your project files to `/var/www/parsspeed`.

#### Option 2: Manual Installation

##### Step 1: System Update

```bash
sudo apt update && sudo apt upgrade -y
```

##### Step 2: Install Required Packages

```bash
sudo apt install nginx php-fpm php-curl php-json php-xml php-mbstring git unzip -y
```

**Note:** The script will automatically detect your PHP version. Common versions are 8.1, 8.2, or 8.3.

##### Step 3: Clone Repository

```bash
cd /var/www
sudo git clone https://github.com/bootkitt/parsspeed.git
sudo chown -R www-data:www-data parsspeed
sudo chmod -R 755 parsspeed
```

##### Step 4: Create Data Directory

```bash
sudo mkdir -p /var/www/parsspeed/data
sudo chown -R www-data:www-data /var/www/parsspeed/data
sudo chmod -R 755 /var/www/parsspeed/data
```

##### Step 5: Nginx Configuration (Critical)

Create `/etc/nginx/sites-available/parsspeed`:

```nginx
server {
    listen 80;
    server_name your-domain.com;  # Replace with your domain or IP
    root /var/www/parsspeed;
    index index.php;

    # ⚠️ CRITICAL SETTINGS FOR ACCURATE UPLOAD SPEED ⚠️
    client_max_body_size 100M;
    client_body_buffer_size 128k;
    
    # Disable buffering for accurate upload speed measurement
    proxy_request_buffering off;
    fastcgi_request_buffering off;
    fastcgi_buffering off;

    location / {
        try_files $uri $uri/ /index.php?$query_string;
    }

    location ~ \.php$ {
        include snippets/fastcgi-php.conf;
        fastcgi_pass unix:/var/run/php/php-fpm.sock;  # Adjust version if needed
        
        # Critical: Disable PHP buffering
        fastcgi_request_buffering off;
        fastcgi_buffering off;
    }
}
```

**Important:** Replace `your-domain.com` with your actual domain name or use `_` for IP-based access.

##### Step 6: Activate Site

```bash
# Remove default site (optional)
sudo rm -f /etc/nginx/sites-enabled/default

# Enable ParsSpeed site
sudo ln -s /etc/nginx/sites-available/parsspeed /etc/nginx/sites-enabled/

# Test configuration
sudo nginx -t

# Reload Nginx
sudo systemctl reload nginx
sudo systemctl restart php-fpm  # Adjust version: php8.1-fpm, php8.2-fpm, etc.
```

##### Step 7: Configure Firewall (UFW)

```bash
# Allow HTTP
sudo ufw allow 80/tcp

# Allow HTTPS (if using SSL)
sudo ufw allow 443/tcp

# Enable firewall
sudo ufw enable
```

---

### 🔧 PHP-FPM Optimization (Optional but Recommended)

Edit PHP-FPM configuration for better performance:

```bash
# Find your PHP version
php -v

# Edit PHP-FPM config (replace 8.1 with your version)
sudo nano /etc/php/8.1/fpm/php.ini
```

Add or modify these settings:

```ini
output_buffering = Off
implicit_flush = On
max_execution_time = 300
upload_max_filesize = 100M
post_max_size = 100M
memory_limit = 256M
```

Restart PHP-FPM:

```bash
sudo systemctl restart php8.1-fpm  # Adjust version
```

---

### 🔒 SSL/HTTPS Setup (Optional)

#### Using Let's Encrypt (Certbot)

```bash
# Install Certbot
sudo apt install certbot python3-certbot-nginx -y

# Obtain SSL certificate
sudo certbot --nginx -d your-domain.com

# Auto-renewal test
sudo certbot renew --dry-run
```

After SSL setup, update Nginx config to include HTTPS redirect and SSL settings.

---

### ✅ Testing

1. Open your browser and navigate to `http://your-domain.com` or `http://your-server-ip`
2. Start a speed test
3. Compare upload results with speedtest.net or other reliable speed test tools
4. Upload speed should match closely (within 5-10% margin)

---

### 🐛 Troubleshooting

#### "Upload speed is too high (unrealistic)"

- **Cause:** Nginx/Apache buffering is still active
- **Solution:** 
  - Verify `fastcgi_request_buffering off;` is in your Nginx config
  - Check PHP-FPM settings: `output_buffering = Off`
  - Restart services: `sudo systemctl restart nginx php-fpm`

#### "Upload speed is too low"

- **Cause:** Server bandwidth limitations or PHP timeout
- **Solution:**
  - Check server bandwidth: `sudo iperf3 -s` (on server) and test from client
  - Increase PHP `max_execution_time` in `php.ini`
  - Check server resources: `htop` or `free -h`

#### "Test won't start"

- **Cause:** CORS issues, PHP errors, or file permissions
- **Solution:**
  - Check PHP error logs: `sudo tail -f /var/log/php8.1-fpm.log`
  - Check Nginx error logs: `sudo tail -f /var/log/nginx/error.log`
  - Verify file permissions: `sudo chown -R www-data:www-data /var/www/parsspeed`
  - Check browser console (F12) for JavaScript errors

#### "403 Forbidden" or "Permission Denied"

- **Cause:** Incorrect file permissions
- **Solution:**
  ```bash
  sudo chown -R www-data:www-data /var/www/parsspeed
  sudo chmod -R 755 /var/www/parsspeed
  sudo chmod -R 775 /var/www/parsspeed/data
  ```

#### "502 Bad Gateway"

- **Cause:** PHP-FPM not running or wrong socket path
- **Solution:**
  ```bash
  # Check PHP-FPM status
  sudo systemctl status php-fpm
  
  # Find correct socket path
  ls -la /var/run/php/
  
  # Update Nginx config with correct socket path
  # Restart services
  sudo systemctl restart php-fpm nginx
  ```

---

### 📊 Performance Monitoring

Monitor your server performance:

```bash
# Check Nginx status
sudo systemctl status nginx

# Check PHP-FPM status
sudo systemctl status php-fpm

# View real-time logs
sudo tail -f /var/log/nginx/access.log
sudo tail -f /var/log/nginx/error.log
sudo tail -f /var/log/php8.1-fpm.log

# Check server resources
htop
df -h
free -h
```

---

## 🇹🇷 Türkçe

### 📋 Gereksinimler

- Ubuntu 20.04 LTS veya daha yeni
- Root veya sudo erişimi
- Minimum 1GB RAM
- En az 5GB boş disk alanı
- Domain adı (opsiyonel, IP adresi de kullanılabilir)

### ⚠️ Neden VPS Gerekli?

Paylaşımlı hosting'de upload testi doğru çalışmaz çünkü Apache/Nginx gelen datayı buffer'lıyor. Doğru sonuç almak için buffering'in kapatıldığı bir VPS gerekiyor.

| Platform | Upload Test Doğruluğu |
|----------|---------------------|
| Paylaşımlı Hosting | ❌ Buffer sorunu |
| VPS (Nginx) | ✅ Doğru sonuç |
| VPS (Apache) | ⚠️ Ayar gerekli |
| Localhost | ❌ Network testi yok |

---

### 🚀 Kurulum Yöntemleri

#### Seçenek 1: Otomatik Kurulum (Önerilen)

Nginx ayarları optimize edilmiş ParsSpeed'i kurmanın en kolay yolu:

```bash
wget https://raw.githubusercontent.com/bootkitt/parsspeed/main/install.sh && chmod +x install.sh && ./install.sh
```

Script çalıştıktan sonra, proje dosyalarınızı `/var/www/parsspeed` dizinine yükleyin.

#### Seçenek 2: Manuel Kurulum

##### Adım 1: Sistem Güncellemesi

```bash
sudo apt update && sudo apt upgrade -y
```

##### Adım 2: Gerekli Paketleri Kur

```bash
sudo apt install nginx php-fpm php-curl php-json php-xml php-mbstring git unzip -y
```

**Not:** Script PHP versiyonunuzu otomatik algılayacaktır. Yaygın versiyonlar 8.1, 8.2 veya 8.3'tür.

##### Adım 3: Repository'yi Klonla

```bash
cd /var/www
sudo git clone https://github.com/bootkitt/parsspeed.git
sudo chown -R www-data:www-data parsspeed
sudo chmod -R 755 parsspeed
```

##### Adım 4: Data Dizini Oluştur

```bash
sudo mkdir -p /var/www/parsspeed/data
sudo chown -R www-data:www-data /var/www/parsspeed/data
sudo chmod -R 755 /var/www/parsspeed/data
```

##### Adım 5: Nginx Yapılandırması (Kritik)

`/etc/nginx/sites-available/parsspeed` dosyasını oluşturun:

```nginx
server {
    listen 80;
    server_name your-domain.com;  # Domain adınızla veya IP ile değiştirin
    root /var/www/parsspeed;
    index index.php;

    # ⚠️ DOĞRU UPLOAD HIZI İÇİN KRİTİK AYARLAR ⚠️
    client_max_body_size 100M;
    client_body_buffer_size 128k;
    
    # Doğru upload hızı ölçümü için buffering'i kapat
    proxy_request_buffering off;
    fastcgi_request_buffering off;
    fastcgi_buffering off;

    location / {
        try_files $uri $uri/ /index.php?$query_string;
    }

    location ~ \.php$ {
        include snippets/fastcgi-php.conf;
        fastcgi_pass unix:/var/run/php/php-fpm.sock;  # Versiyona göre ayarlayın
        
        # Kritik: PHP buffering'i kapat
        fastcgi_request_buffering off;
        fastcgi_buffering off;
    }
}
```

**Önemli:** `your-domain.com` yerine gerçek domain adınızı yazın veya IP tabanlı erişim için `_` kullanın.

##### Adım 6: Siteyi Aktifleştir

```bash
# Varsayılan siteyi kaldır (opsiyonel)
sudo rm -f /etc/nginx/sites-enabled/default

# ParsSpeed sitesini etkinleştir
sudo ln -s /etc/nginx/sites-available/parsspeed /etc/nginx/sites-enabled/

# Yapılandırmayı test et
sudo nginx -t

# Nginx'i yeniden yükle
sudo systemctl reload nginx
sudo systemctl restart php-fpm  # Versiyona göre: php8.1-fpm, php8.2-fpm, vb.
```

##### Adım 7: Firewall Yapılandırması (UFW)

```bash
# HTTP'ye izin ver
sudo ufw allow 80/tcp

# HTTPS'e izin ver (SSL kullanıyorsanız)
sudo ufw allow 443/tcp

# Firewall'u etkinleştir
sudo ufw enable
```

---

### 🔧 PHP-FPM Optimizasyonu (Opsiyonel ama Önerilen)

Daha iyi performans için PHP-FPM yapılandırmasını düzenleyin:

```bash
# PHP versiyonunuzu bulun
php -v

# PHP-FPM config'i düzenleyin (8.1'i versiyonunuzla değiştirin)
sudo nano /etc/php/8.1/fpm/php.ini
```

Bu ayarları ekleyin veya değiştirin:

```ini
output_buffering = Off
implicit_flush = On
max_execution_time = 300
upload_max_filesize = 100M
post_max_size = 100M
memory_limit = 256M
```

PHP-FPM'i yeniden başlatın:

```bash
sudo systemctl restart php8.1-fpm  # Versiyona göre ayarlayın
```

---

### 🔒 SSL/HTTPS Kurulumu (Opsiyonel)

#### Let's Encrypt (Certbot) Kullanarak

```bash
# Certbot'u kur
sudo apt install certbot python3-certbot-nginx -y

# SSL sertifikası al
sudo certbot --nginx -d your-domain.com

# Otomatik yenileme testi
sudo certbot renew --dry-run
```

SSL kurulumundan sonra, Nginx yapılandırmasını HTTPS yönlendirmesi ve SSL ayarlarını içerecek şekilde güncelleyin.

---

### ✅ Test Etme

1. Tarayıcınızda `http://your-domain.com` veya `http://sunucu-ip-adresiniz` adresini açın
2. Hız testini başlatın
3. Upload sonuçlarını speedtest.net veya diğer güvenilir hız testi araçlarıyla karşılaştırın
4. Upload hızı yakın olmalıdır (%5-10 marj içinde)

---

### 🐛 Sorun Giderme

#### "Upload hızı çok yüksek (gerçekçi değil)"

- **Neden:** Nginx/Apache buffering hala aktif
- **Çözüm:** 
  - Nginx config'inizde `fastcgi_request_buffering off;` olduğunu doğrulayın
  - PHP-FPM ayarlarını kontrol edin: `output_buffering = Off`
  - Servisleri yeniden başlatın: `sudo systemctl restart nginx php-fpm`

#### "Upload hızı çok düşük"

- **Neden:** Sunucu bandwidth limiti veya PHP timeout sorunu
- **Çözüm:**
  - Sunucu bandwidth'ini kontrol edin: `sudo iperf3 -s` (sunucuda) ve client'tan test edin
  - PHP `max_execution_time` değerini `php.ini`'de artırın
  - Sunucu kaynaklarını kontrol edin: `htop` veya `free -h`

#### "Test başlamıyor"

- **Neden:** CORS sorunları, PHP hataları veya dosya izinleri
- **Çözüm:**
  - PHP hata loglarını kontrol edin: `sudo tail -f /var/log/php8.1-fpm.log`
  - Nginx hata loglarını kontrol edin: `sudo tail -f /var/log/nginx/error.log`
  - Dosya izinlerini doğrulayın: `sudo chown -R www-data:www-data /var/www/parsspeed`
  - Tarayıcı konsolunu (F12) JavaScript hataları için kontrol edin

#### "403 Forbidden" veya "İzin Reddedildi"

- **Neden:** Yanlış dosya izinleri
- **Çözüm:**
  ```bash
  sudo chown -R www-data:www-data /var/www/parsspeed
  sudo chmod -R 755 /var/www/parsspeed
  sudo chmod -R 775 /var/www/parsspeed/data
  ```

#### "502 Bad Gateway"

- **Neden:** PHP-FPM çalışmıyor veya yanlış socket yolu
- **Çözüm:**
  ```bash
  # PHP-FPM durumunu kontrol et
  sudo systemctl status php-fpm
  
  # Doğru socket yolunu bul
  ls -la /var/run/php/
  
  # Nginx config'i doğru socket yoluyla güncelle
  # Servisleri yeniden başlat
  sudo systemctl restart php-fpm nginx
  ```

---

### 📊 Performans İzleme

Sunucu performansınızı izleyin:

```bash
# Nginx durumunu kontrol et
sudo systemctl status nginx

# PHP-FPM durumunu kontrol et
sudo systemctl status php-fpm

# Gerçek zamanlı logları görüntüle
sudo tail -f /var/log/nginx/access.log
sudo tail -f /var/log/nginx/error.log
sudo tail -f /var/log/php8.1-fpm.log

# Sunucu kaynaklarını kontrol et
htop
df -h
free -h
```

---

## 📝 Additional Notes / Ek Notlar

- **Security:** Always keep your system and packages updated
- **Backup:** Regularly backup your configuration files
- **Monitoring:** Set up monitoring for server resources and uptime
- **Updates:** Check for ParsSpeed updates regularly

- **Güvenlik:** Sisteminizi ve paketlerinizi her zaman güncel tutun
- **Yedekleme:** Yapılandırma dosyalarınızı düzenli olarak yedekleyin
- **İzleme:** Sunucu kaynakları ve çalışma süresi için izleme kurun
- **Güncellemeler:** ParsSpeed güncellemelerini düzenli olarak kontrol edin

---

Developed with ❤️ by **bootkitt**
