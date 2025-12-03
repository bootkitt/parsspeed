#!/bin/bash

# Renkler
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m'

echo -e "${GREEN}=== ParsSpeed Otomatik Kurulum Sihirbazı ===${NC}"
echo "Bu script Ubuntu sunucunuzu ParsSpeed için optimize edip kuracaktır."
sleep 3

# 1. Sistem Güncellemesi
echo -e "${YELLOW}[1/5] Sistem güncelleniyor...${NC}"
apt update && apt upgrade -y

# 2. Gerekli Paketlerin Kurulumu
echo -e "${YELLOW}[2/5] Nginx ve PHP paketleri kuruluyor...${NC}"
apt install nginx php-fpm php-curl php-json php-xml unzip git -y

# PHP Versiyonunu bul
PHP_VERSION=$(php -r "echo PHP_MAJOR_VERSION.'.'.PHP_MINOR_VERSION;")
echo "Algılanan PHP Versiyonu: $PHP_VERSION"

# 3. Dizin Yapısı
echo -e "${YELLOW}[3/5] Dizinler oluşturuluyor...${NC}"
mkdir -p /var/www/parsspeed
chown -R www-data:www-data /var/www/parsspeed
chmod -R 755 /var/www/parsspeed

# 4. Nginx Yapılandırması (Kritik Buffer Ayarları)
echo -e "${YELLOW}[4/5] Nginx optimize ediliyor...${NC}"

cat > /etc/nginx/sites-available/parsspeed <<EOF
server {
    listen 80;
    server_name _;
    root /var/www/parsspeed;
    index index.php;

    # ParsSpeed icin Kritik Ayarlar (Upload Testi Icin)
    client_max_body_size 100M;
    client_body_buffer_size 128k;
    
    # Buffering KAPALI (Upload hizi dogru olcumu icin sart)
    proxy_request_buffering off;
    fastcgi_request_buffering off;
    fastcgi_buffering off;

    location / {
        try_files \$uri \$uri/ /index.php?\$query_string;
    }

    location ~ \.php$ {
        include snippets/fastcgi-php.conf;
        fastcgi_pass unix:/var/run/php/php${PHP_VERSION}-fpm.sock;
        
        # PHP Buffering Kapatma
        fastcgi_request_buffering off;
        fastcgi_buffering off;
    }
}
EOF

# Varsayılan siteyi kaldır ve ParsSpeed'i aktifleştir
rm -f /etc/nginx/sites-enabled/default
ln -s /etc/nginx/sites-available/parsspeed /etc/nginx/sites-enabled/
nginx -t
systemctl reload nginx
systemctl restart php${PHP_VERSION}-fpm

# 5. Dosyaları Kopyala (Eğer git clone ile gelmediyse, manuel atılacaksa uyar)
echo -e "${YELLOW}[5/5] Kurulum tamamlanıyor...${NC}"

echo -e "${GREEN}=========================================${NC}"
echo -e "${GREEN}   KURULUM BAŞARIYLA TAMAMLANDI!   ${NC}"
echo -e "${GREEN}=========================================${NC}"
echo ""
echo "Lütfen proje dosyalarınızı (index.php, assets/, lang/ vb.)"
echo "şu dizine yükleyin: /var/www/parsspeed"
echo ""
echo "IP Adresiniz: $(curl -s ifconfig.me)"
echo "Test URL: http://$(curl -s ifconfig.me)"
echo ""

