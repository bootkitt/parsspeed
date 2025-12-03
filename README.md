# 🐯 ParsSpeed

**High-Precision, Real-World Internet Speed Test / Yüksek Hassasiyetli, Gerçekçi İnternet Hız Testi**

![ParsSpeed Preview](screenshots/result-en.png)

## 🇬🇧 English

![ParsSpeed Test Interface](screenshots/test-en.png)

ParsSpeed is an open-source internet speed test tool designed for **technical accuracy** and **transparency**.

While many standard speed test tools focus on "peak theoretical speed" by connecting to the nearest local ISP server, ParsSpeed aims to measure your **real-world connectivity performance**. It bypasses common web server limitations to provide data that reflects your actual browsing and streaming experience.

**Why ParsSpeed?**
Standard web-based speed tests often face technical bottlenecks like **Server-Side Buffering** (Nginx/Apache) which can artificially inflate upload speed results. ParsSpeed solves this engineering challenge to deliver raw, sustained throughput metrics.

### 🚀 Key Features
- **🎯 Technical Precision:** Designed to measure sustained throughput rather than just "burst" speed.
- **🧵 Hybrid Testing:** Performs both **Single-Thread** (simulating normal file downloads) and **Multi-Thread** (stress testing) to show the full picture.
- **⚡ True Upload Speed:** Implements a **Streaming Upload** architecture to bypass web server buffering and measure the actual network capacity.
- **📊 Deep Analysis:** Jitter, Ping, and Bufferbloat grading for a complete network quality assessment.
- **🌍 Realistic Routing:** Encourages testing against real internet backbones rather than just local cache servers.

---

### 🛠️ Installation

#### Option 1: Automatic Installation (Ubuntu VPS)
The easiest way to install ParsSpeed with optimized Nginx settings.

```bash
wget https://raw.githubusercontent.com/bootkitt/parsspeed/main/install.sh && chmod +x install.sh && ./install.sh
```

#### Option 2: Manual Installation

1. **Install Requirements:**
   ```bash
   sudo apt update
   sudo apt install nginx php-fpm php-curl php-json php-xml git -y
   ```

2. **Clone Repository:**
   ```bash
   cd /var/www
   git clone https://github.com/bootkitt/parsspeed.git
   chown -R www-data:www-data parsspeed
   ```

3. **Nginx Configuration (Critical):**
   Create `/etc/nginx/sites-available/parsspeed`. **Buffering must be disabled to prevent false positive upload results.**

   ```nginx
   server {
       listen 80;
       server_name your-domain.com;
       root /var/www/parsspeed;
       index index.php;

       # ⚠️ CRITICAL SETTINGS FOR RAW SPEED ⚠️
       client_max_body_size 100M;
       client_body_buffer_size 128k;
       proxy_request_buffering off;
       fastcgi_request_buffering off;
       fastcgi_buffering off;

       location / {
           try_files $uri $uri/ /index.php?$query_string;
       }

       location ~ \.php$ {
           include snippets/fastcgi-php.conf;
           fastcgi_pass unix:/var/run/php/php-fpm.sock; 
           fastcgi_request_buffering off;
           fastcgi_buffering off;
       }
   }
   ```

4. **Activate Site:**
   ```bash
   ln -s /etc/nginx/sites-available/parsspeed /etc/nginx/sites-enabled/
   nginx -t
   systemctl reload nginx
   ```

> 📖 **Need detailed setup instructions?** See the complete [Ubuntu VPS Setup Guide](UBUNTU_VPS_SETUP.md) for troubleshooting, SSL configuration, and advanced settings.

---

## 🇹🇷 Türkçe

![ParsSpeed Test Arayüzü](screenshots/test-tr.png)

ParsSpeed, **teknik doğruluk** ve **şeffaflık** odaklı, açık kaynaklı bir internet hız testi aracıdır.

Standart hız testi araçları genellikle en yakındaki sunucuya bağlanarak "teorik zirve hızını" ölçmeye odaklanırken, ParsSpeed **gerçek dünya kullanım senaryolarını** baz alır. Web sunucularının doğal limitlerini aşarak, günlük kullanımınızı (dosya indirme, video izleme) en doğru yansıtan verileri sunmayı hedefler.

**Neden ParsSpeed?**
Web tabanlı hız testlerinde sıkça karşılaşılan teknik bir sorun olan **Sunucu Taraflı Ön Bellekleme (Buffering)**, özellikle upload hızlarının hatalı (olduğundan yüksek) görünmesine neden olabilir. ParsSpeed, bu mühendislik sorununu özel bir **Streaming** mimarisi ile çözerek ağınızın saf kapasitesini ölçer.

### 🚀 Temel Özellikler
- **🎯 Teknik Hassasiyet:** Sadece anlık "burst" hızı değil, sürdürülebilir gerçek hızı ölçmek için tasarlanmıştır.
- **🧵 Hibrit Test:** Hem **Tek Kanal (Single-Thread)** hem de **Çok Kanal (Multi-Thread)** testleri ile bağlantınızın davranışını analiz eder.
- **⚡ Gerçek Upload Hızı:** Nginx/Apache buffering limitlerini aşarak, verinin ağ üzerindeki gerçek seyahat hızını ölçer.
- **📊 Derin Analiz:** Jitter, Ping ve Bufferbloat derecelendirmesi ile hat kalitesini puanlar.
- **🌍 Gerçekçi Rotalama:** Sadece lokal sunucularla değil, gerçek internet omurgası üzerindeki performansı görmenizi sağlar.

![ParsSpeed Sonuç Ekranı](screenshots/result-tr.png)

### 🛠️ Kurulum

Detaylı kurulum talimatları için [Ubuntu VPS Kurulum Rehberi](UBUNTU_VPS_SETUP.md) dosyasına bakabilirsiniz. Bu rehberde sorun giderme, SSL yapılandırması ve gelişmiş ayarlar bulunmaktadır.

---

Developed with ❤️ by **bootkitt**
