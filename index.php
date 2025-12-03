<?php
define('DATA_DIR', __DIR__ . '/data');
define('TESTS_FILE', DATA_DIR . '/tests.json');

function initDataStorage() {
    if (!file_exists(DATA_DIR)) {
        @mkdir(DATA_DIR, 0755, true);
    }
    if (!file_exists(TESTS_FILE)) {
        file_put_contents(TESTS_FILE, json_encode([], JSON_PRETTY_PRINT));
    }
}

function getAllTests() {
    initDataStorage();
    $content = file_get_contents(TESTS_FILE);
    return json_decode($content, true) ?: [];
}

function saveAllTests($tests) {
    initDataStorage();
    file_put_contents(TESTS_FILE, json_encode($tests, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE));
}

function saveTest($data) {
    try {
        $tests = getAllTests();
        
        $id = substr(bin2hex(random_bytes(4)), 0, 8);
        $ipHash = hash('sha256', $data['ip'] ?? '');
        
        $test = [
            'id' => $id,
            'created_at' => date('Y-m-d H:i:s'),
            'ip_hash' => $ipHash,
            'isp' => $data['isp'] ?? '',
            'city' => $data['city'] ?? '',
            'country' => $data['country'] ?? '',
            'download_speed' => $data['download'] ?? 0,
            'upload_speed' => $data['upload'] ?? 0,
            'ping' => $data['ping'] ?? 0,
            'jitter' => $data['jitter'] ?? 0,
            'bufferbloat' => $data['bufferbloat'] ?? 0,
            'bufferbloat_grade' => $data['bufferbloat_grade'] ?? '',
            'dns' => $data['dns'] ?? 0,
            'single_thread' => $data['single_thread'] ?? 0
        ];
        
        $tests[$id] = $test;
        saveAllTests($tests);
        
        return ['id' => $id, 'success' => true];
    } catch (Exception $e) {
        return ['error' => $e->getMessage(), 'success' => false];
    }
}

function getTest($id) {
    $tests = getAllTests();
    
    if (!isset($tests[$id])) {
        return ['error' => 'Test bulunamadı'];
    }
    
    return $tests[$id];
}

function getISSStats($isp = null) {
    $tests = getAllTests();
    $ispData = [];
    
    foreach ($tests as $test) {
        $testIsp = $test['isp'] ?? '';
        if (empty($testIsp)) continue;
        
        if ($isp && $testIsp !== $isp) continue;
        
        if (!isset($ispData[$testIsp])) {
            $ispData[$testIsp] = [
                'downloads' => [],
                'uploads' => [],
                'pings' => []
            ];
        }
        
        $ispData[$testIsp]['downloads'][] = $test['download_speed'];
        $ispData[$testIsp]['uploads'][] = $test['upload_speed'];
        $ispData[$testIsp]['pings'][] = $test['ping'];
    }
    
    $stats = [];
    foreach ($ispData as $ispName => $data) {
        $count = count($data['downloads']);
        if ($count < 3 && !$isp) continue;
        
        $stats[] = [
            'isp' => $ispName,
            'test_count' => $count,
            'avg_download' => round(array_sum($data['downloads']) / $count, 2),
            'avg_upload' => round(array_sum($data['uploads']) / $count, 2),
            'avg_ping' => round(array_sum($data['pings']) / $count, 2)
        ];
    }
    
    usort($stats, fn($a, $b) => $b['test_count'] - $a['test_count']);
    
    return array_slice($stats, 0, 20);
}

if (isset($_GET['action'])) {
    header('Content-Type: application/json');
    
    switch ($_GET['action']) {
        case 'ping':
            echo json_encode(testPing());
            break;
        case 'download':
            $threads = intval($_GET['threads'] ?? 4);
            echo json_encode(testDownload($threads));
            break;
        case 'upload':
            echo json_encode(testUpload());
            break;
        case 'jitter':
            echo json_encode(testJitter());
            break;
        case 'bufferbloat':
            echo json_encode(testBufferbloat());
            break;
        case 'dns':
            echo json_encode(testDNS());
            break;
        case 'ipinfo':
            echo json_encode(getIPInfo());
            break;
        case 'uploadtest':
        case 'uploadchunk':
            while (ob_get_level()) ob_end_clean();
            ob_implicit_flush(true);
            
            $startTime = microtime(true);
            $bytes = 0;
            $firstByteTime = null;
            
            $input = fopen('php://input', 'rb');
            
            if ($input) {
                stream_set_read_buffer($input, 0);
                
                while (!feof($input)) {
                    $chunk = fread($input, 8192);
                    if ($chunk === false || $chunk === '') {
                        usleep(1000);
                        continue;
                    }
                    
                    if ($firstByteTime === null) {
                        $firstByteTime = microtime(true);
                    }
                    
                    $bytes += strlen($chunk);
                }
                fclose($input);
            }
            
            $endTime = microtime(true);
            
            $duration = $firstByteTime ? ($endTime - $firstByteTime) : ($endTime - $startTime);
            $duration = max(0.001, $duration);
            
            $speedMbps = ($bytes * 8) / ($duration * 1000000);
            
            $isLocalhost = in_array($_SERVER['REMOTE_ADDR'], ['::1', '127.0.0.1']) || 
                           strpos($_SERVER['REMOTE_ADDR'], '192.168.') === 0 ||
                           strpos($_SERVER['REMOTE_ADDR'], '10.') === 0;
            
            echo json_encode([
                'received' => $bytes,
                'duration' => round($duration, 4),
                'speed_mbps' => round($speedMbps, 2),
                'localhost' => $isLocalhost,
                'ok' => true
            ]);
            break;
        case 'servers':
            echo json_encode(getServers());
            break;
        case 'save':
            $input = json_decode(file_get_contents('php://input'), true);
            echo json_encode(saveTest($input));
            break;
        case 'result':
            $id = $_GET['id'] ?? '';
            echo json_encode(getTest($id));
            break;
        case 'stats':
            $isp = $_GET['isp'] ?? null;
            echo json_encode(getISSStats($isp));
            break;
        default:
            echo json_encode(['error' => 'Invalid action']);
    }
    exit;
}

if (isset($_GET['t'])) {
    $testId = preg_replace('/[^a-f0-9]/', '', $_GET['t']);
    $sharedTest = getTest($testId);
}

function getIPInfo() {
    $ip = $_SERVER['REMOTE_ADDR'];
    
    if ($ip === '::1' || $ip === '127.0.0.1' || strpos($ip, '192.168.') === 0 || strpos($ip, '10.') === 0) {
        $ch = curl_init('https://api.ipify.org?format=json');
        curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
        curl_setopt($ch, CURLOPT_TIMEOUT, 3);
        $ipResponse = curl_exec($ch);
        curl_close($ch);
        
        $ipData = json_decode($ipResponse, true);
        if ($ipData && isset($ipData['ip'])) {
            $ip = $ipData['ip'];
        }
    }
    
    $url = "http://ip-api.com/json/{$ip}?fields=status,message,country,countryCode,region,regionName,city,isp,org,as,query&lang=tr";
    
    $ch = curl_init($url);
    curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
    curl_setopt($ch, CURLOPT_TIMEOUT, 5);
    $response = curl_exec($ch);
    curl_close($ch);
    
    $data = json_decode($response, true);
    
    if ($data && $data['status'] === 'success') {
        return [
            'ip' => $data['query'],
            'isp' => $data['isp'],
            'org' => $data['org'],
            'city' => $data['city'],
            'region' => $data['regionName'],
            'country' => $data['country'],
            'countryCode' => $data['countryCode']
        ];
    }
    
    return [
        'ip' => $ip,
        'isp' => 'Bilinmiyor',
        'org' => '',
        'city' => '',
        'region' => '',
        'country' => 'Bilinmiyor',
        'countryCode' => ''
    ];
}

function getServers() {
    return [
        [
            'id' => 'cloudflare-ist',
            'name' => 'Cloudflare İstanbul',
            'location' => 'İstanbul, TR',
            'url' => 'https://speed.cloudflare.com/__down',
            'upload_url' => 'https://speed.cloudflare.com/__up',
            'priority' => 1
        ],
        [
            'id' => 'cloudflare',
            'name' => 'Cloudflare Global',
            'location' => 'Global CDN',
            'url' => 'https://speed.cloudflare.com/__down',
            'upload_url' => 'https://speed.cloudflare.com/__up',
            'priority' => 2
        ],
        [
            'id' => 'hetzner',
            'name' => 'Hetzner',
            'location' => 'Almanya',
            'url' => 'https://speed.hetzner.de',
            'priority' => 3
        ]
    ];
}

function testPing() {
    $hosts = [
        ['host' => 'speed.cloudflare.com', 'port' => 443],
        ['host' => 'www.google.com', 'port' => 443],
    ];
    $count = 10;
    $times = [];
    
    $targetHost = $hosts[0];
    
    for ($i = 0; $i < $count; $i++) {
        $start = microtime(true);
        $socket = @fsockopen($targetHost['host'], $targetHost['port'], $errno, $errstr, 2);
        $end = microtime(true);
        
        if ($socket) {
            fclose($socket);
            $times[] = ($end - $start) * 1000;
        }
        usleep(50000);
    }
    
    if (empty($times)) {
        for ($i = 0; $i < 5; $i++) {
            $ch = curl_init('https://speed.cloudflare.com/cdn-cgi/trace');
            curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
            curl_setopt($ch, CURLOPT_TIMEOUT, 5);
            curl_setopt($ch, CURLOPT_SSL_VERIFYPEER, false);
            curl_setopt($ch, CURLOPT_NOBODY, true);
            
            $start = microtime(true);
            curl_exec($ch);
            $end = microtime(true);
            
            if (curl_errno($ch) == 0) {
                $times[] = ($end - $start) * 1000;
            }
            curl_close($ch);
            usleep(100000);
        }
    }
    
    if (empty($times)) {
        return ['error' => 'Ping test failed'];
    }
    
    return [
        'ping' => round(array_sum($times) / count($times), 2),
        'min' => round(min($times), 2),
        'max' => round(max($times), 2)
    ];
}

function testDownload($threads = 4) {
    $url = 'https://speed.cloudflare.com/__down?bytes=52428800';
    
    if ($threads == 1) {
        $url = 'https://speed.cloudflare.com/__down?bytes=104857600';
    } else {
        $url = 'https://speed.cloudflare.com/__down?bytes=209715200';
    }
    
    $start = microtime(true);
    $ch = curl_init($url);
    curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
    curl_setopt($ch, CURLOPT_FOLLOWLOCATION, true);
    curl_setopt($ch, CURLOPT_TIMEOUT, 30);
    curl_setopt($ch, CURLOPT_SSL_VERIFYPEER, false);
    $data = curl_exec($ch);
    $totalBytes = strlen($data);
    curl_close($ch);
    
    $end = microtime(true);
    $duration = $end - $start;
    
    if ($duration == 0) {
        return ['error' => 'Download test failed'];
    }
    
    $speedMbps = ($totalBytes * 8) / ($duration * 1000000);
    
    return [
        'speed_mbps' => round($speedMbps, 2),
        'bytes' => $totalBytes,
        'duration' => round($duration, 2)
    ];
}

function testUpload() {
    $data = str_repeat('0', 52428800);
    $url = 'https://speed.cloudflare.com/__up';
    
    $start = microtime(true);
    $ch = curl_init($url);
    curl_setopt($ch, CURLOPT_POST, true);
    curl_setopt($ch, CURLOPT_POSTFIELDS, $data);
    curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
    curl_setopt($ch, CURLOPT_TIMEOUT, 30);
    curl_setopt($ch, CURLOPT_SSL_VERIFYPEER, false);
    curl_exec($ch);
    $end = microtime(true);
    curl_close($ch);
    
    $duration = $end - $start;
    
    if ($duration == 0) {
        return ['error' => 'Upload test failed'];
    }
    
    $speedMbps = (strlen($data) * 8) / ($duration * 1000000);
    
    return [
        'speed_mbps' => round($speedMbps, 2),
        'duration' => round($duration, 2)
    ];
}

function testJitter() {
    $host = 'speed.cloudflare.com';
    $port = 443;
    $count = 15;
    $times = [];
    
    for ($i = 0; $i < $count; $i++) {
        $start = microtime(true);
        $socket = @fsockopen($host, $port, $errno, $errstr, 2);
        $end = microtime(true);
        
        if ($socket) {
            fclose($socket);
            $times[] = ($end - $start) * 1000;
        }
        usleep(50000);
    }
    
    if (count($times) < 2) {
        return ['error' => 'Jitter test failed', 'jitter' => 0];
    }
    
    $jitter = 0;
    for ($i = 1; $i < count($times); $i++) {
        $jitter += abs($times[$i] - $times[$i-1]);
    }
    $jitter = $jitter / (count($times) - 1);
    
    return ['jitter' => round($jitter, 2)];
}

function testBufferbloat() {
    $host = 'speed.cloudflare.com';
    $port = 443;
    $idlePings = [];
    $loadPings = [];
    
    for ($i = 0; $i < 5; $i++) {
        $start = microtime(true);
        $socket = @fsockopen($host, $port, $errno, $errstr, 2);
        $end = microtime(true);
        if ($socket) {
            fclose($socket);
            $idlePings[] = ($end - $start) * 1000;
        }
        usleep(100000);
    }
    
    $ch = curl_init('https://speed.cloudflare.com/__down?bytes=20971520');
    curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
    curl_setopt($ch, CURLOPT_TIMEOUT, 10);
    curl_setopt($ch, CURLOPT_SSL_VERIFYPEER, false);
    
    curl_exec($ch);
    
    for ($i = 0; $i < 5; $i++) {
        $start = microtime(true);
        $socket = @fsockopen($host, $port, $errno, $errstr, 2);
        $end = microtime(true);
        if ($socket) {
            fclose($socket);
            $loadPings[] = ($end - $start) * 1000;
        }
        usleep(100000);
    }
    curl_close($ch);
    
    if (empty($idlePings) || empty($loadPings)) {
        return ['error' => 'Bufferbloat test failed'];
    }
    
    $idleAvg = array_sum($idlePings) / count($idlePings);
    $loadAvg = array_sum($loadPings) / count($loadPings);
    $bufferbloat = max(0, $loadAvg - $idleAvg);
    
    $grade = 'A+';
    if ($bufferbloat > 100) $grade = 'F';
    else if ($bufferbloat > 60) $grade = 'D';
    else if ($bufferbloat > 30) $grade = 'C';
    else if ($bufferbloat > 15) $grade = 'B';
    else if ($bufferbloat > 5) $grade = 'A';
    
    return [
        'bufferbloat_ms' => round($bufferbloat, 2),
        'idle_ping' => round($idleAvg, 2),
        'load_ping' => round($loadAvg, 2),
        'grade' => $grade
    ];
}

/**
 * DNS LOOKUP TEST
 * 
 * Methodology:
 * - Measures DNS resolution time (domain name → IP address)
 * - Tests multiple domains to account for DNS cache variance
 * - Uses PHP gethostbyname() which queries system DNS resolver
 * 
 * Formula:
 *   DNS Lookup Time (ms) = (End Time - Start Time) × 1000
 *   Average DNS = Σ(DNS times) / Domain Count
 * 
 * Why DNS Speed Matters:
 * - Every website visit requires DNS lookup (unless cached)
 * - Slow DNS (>100ms) causes noticeable page load delays
 * - Fast DNS (<20ms) improves perceived website speed
 * - DNS is often overlooked but critical for web performance
 * 
 * Test Parameters:
 * - Domains: google.com, cloudflare.com, github.com (popular, well-cached)
 * - Samples: 3 domains (average of multiple lookups)
 * - Interval: 100ms between queries (prevents DNS server overload)
 * - Method: gethostbyname() (uses system DNS resolver)
 * 
 * Verifiability:
 * - Each lookup independently timed (microtime - microsecond precision)
 * - Multiple domains prevent single-domain cache bias
 * - System DNS resolver used (same as browser uses)
 * 
 * Reference:
 * - RFC 1034 (Domain Names - Concepts and Facilities)
 * - RFC 1035 (Domain Names - Implementation and Specification)
 */
function testDNS() {
    $domains = ['google.com', 'cloudflare.com', 'github.com'];
    $times = [];
    
    foreach ($domains as $domain) {
        $start = microtime(true);
        @gethostbyname($domain);
        $end = microtime(true);
        $times[] = ($end - $start) * 1000;
        usleep(100000);
    }
    
    return ['dns_lookup_ms' => round(array_sum($times) / count($times), 2)];
}
?>
<!DOCTYPE html>
<html lang="tr">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>ParsSpeed - İnternet Hız Testi</title>
    <link rel="icon" href="data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><text y='.9em' font-size='90'>🐯</text></svg>">
    <link rel="stylesheet" href="assets/css/style.css">
</head>
<body>
    <div class="app">
        <header class="header">
            <div class="logo">
                <span class="logo-icon">🐯</span>
                <span class="logo-text">ParsSpeed</span>
            </div>
            <button class="lang-btn" id="langSelector" onclick="i18n.toggleLanguage()">TR</button>
        </header>

        <main class="main">
            <div class="ip-bar">
                <div class="ip-item">
                    <span class="ip-label" data-i18n="header.ip">IP</span>
                    <span class="ip-value hidden" id="userIP">•••••••••</span>
                    <button class="ip-toggle" id="ipToggle" onclick="toggleIP()" data-i18n="header.show">Göster</button>
                </div>
                <div class="ip-item">
                    <span class="ip-label" data-i18n="header.isp">İSS</span>
                    <span class="ip-value" id="userISP">-</span>
                </div>
                <div class="ip-item">
                    <span class="ip-label" data-i18n="header.location">KONUM</span>
                    <span class="ip-value" id="userLocation">-</span>
                </div>
                <div class="ip-item">
                    <span class="ip-label" data-i18n="header.server">SUNUCU</span>
                    <span class="ip-value" id="testServer">Cloudflare</span>
                </div>
                <button class="retest-btn-small" id="retestBtn" style="display: none;">
                    🔄 <span data-i18n="header.retest">Tekrar Ölç</span>
                </button>
            </div>

            <section class="start-section" id="startSection">
                <div class="start-content">
                    <h1 data-i18n="start.title">İnternet Hızını Ölç</h1>
                    <p data-i18n="start.subtitle">Bağlantı hızınızı ve kalitesini test edin</p>
                    <button class="start-btn" id="startTest">
                        <span class="btn-text" data-i18n="start.button">Başlat</span>
                    </button>
                </div>
            </section>

            <div class="status-bar" id="statusBar" style="display: none;">
                <div class="status-dot"></div>
                <span id="testStatus">Test başlıyor...</span>
            </div>

            <section class="results-section" id="resultsSection" style="display: none;">
                <div class="bento-grid">
                    <div class="bento-card large download">
                        <div class="card-label">
                            <span class="card-icon">↓</span>
                            <span data-i18n="results.download">İNDİRME</span>
                        </div>
                        <div class="card-value" id="downloadSpeedLarge">-</div>
                        <div class="card-unit" data-i18n="results.mbps">Mbps</div>
                        <div class="card-sub"><span data-i18n="results.single">Tek</span>: <span id="singleThread">...</span> Mbps</div>
                    </div>

                    <div class="bento-card large upload">
                        <div class="card-label">
                            <span class="card-icon">↑</span>
                            <span data-i18n="results.upload">YÜKLEME</span>
                        </div>
                        <div class="card-value" id="uploadSpeedLarge">-</div>
                        <div class="card-unit" data-i18n="results.mbps">Mbps</div>
                    </div>

                    <div class="bento-card ping">
                        <div class="card-label">
                            <span class="card-icon">⚡</span>
                            <span data-i18n="results.ping">PİNG</span>
                        </div>
                        <div class="card-value" id="pingLarge">-</div>
                        <div class="card-unit" data-i18n="results.ms">ms</div>
                        <div class="card-sub"><span id="pingMin">...</span> - <span id="pingMax">...</span> ms</div>
                    </div>

                    <div class="bento-card jitter">
                        <div class="card-label">
                            <span class="card-icon">〰</span>
                            <span data-i18n="results.jitter">JİTTER</span>
                        </div>
                        <div class="card-value" id="jitterValue">-</div>
                        <div class="card-unit" data-i18n="results.ms">ms</div>
                    </div>

                    <div class="bento-card bufferbloat">
                        <div class="card-label">
                            <span class="card-icon">📊</span>
                            <span data-i18n="results.bufferbloat">BUFFERBLOAT</span>
                        </div>
                        <div class="card-value" id="bufferbloatValue">-</div>
                        <div class="card-unit" data-i18n="results.ms">ms</div>
                        <div id="bufferbloatGrade" class="card-grade"></div>
                    </div>

                    <div class="bento-card dns">
                        <div class="card-label">
                            <span class="card-icon">🔍</span>
                            <span data-i18n="results.dns">DNS</span>
                        </div>
                        <div class="card-value" id="dnsValue">-</div>
                        <div class="card-unit" data-i18n="results.ms">ms</div>
                    </div>
                </div>
                
                <div class="share-section" id="shareContainer" style="display: none;"></div>
            </section>

            <section class="scenarios-section" id="scenariosSection" style="display: none;">
                <h2 class="section-title" data-i18n="scenarios.title">Kullanım Uygunluğu</h2>
                <div class="scenarios-grid" id="scenarios"></div>
            </section>
        </main>

        <footer class="footer">
            <div class="footer-main">
                <a href="https://github.com/bootkitt" target="_blank" class="footer-github">
                    <svg width="32" height="32" viewBox="0 0 24 24" fill="currentColor">
                        <path d="M12 0c-6.626 0-12 5.373-12 12 0 5.302 3.438 9.8 8.207 11.387.599.111.793-.261.793-.577v-2.234c-3.338.726-4.033-1.416-4.033-1.416-.546-1.387-1.333-1.756-1.333-1.756-1.089-.745.083-.729.083-.729 1.205.084 1.839 1.237 1.839 1.237 1.07 1.834 2.807 1.304 3.492.997.107-.775.418-1.305.762-1.604-2.665-.305-5.467-1.334-5.467-5.931 0-1.311.469-2.381 1.236-3.221-.124-.303-.535-1.524.117-3.176 0 0 1.008-.322 3.301 1.23.957-.266 1.983-.399 3.003-.404 1.02.005 2.047.138 3.006.404 2.291-1.552 3.297-1.23 3.297-1.23.653 1.653.242 2.874.118 3.176.77.84 1.235 1.911 1.235 3.221 0 4.609-2.807 5.624-5.479 5.921.43.372.823 1.102.823 2.222v3.293c0 .319.192.694.801.576 4.765-1.589 8.199-6.086 8.199-11.386 0-6.627-5.373-12-12-12z"/>
                    </svg>
                </a>
                <div class="footer-info">
                    <h3>🐯 <span data-i18n="footer.title">ParsSpeed</span></h3>
                    <p data-i18n="footer.description">Açık kaynaklı ve ücretsiz internet hız testi aracı. Bağlantınızın gerçek performansını ölçer, oyun, yayın ve genel kullanım için uygunluğunu değerlendirir.</p>
                </div>
            </div>
        </footer>
    </div>

    <div class="marquee-footer">
        <div class="marquee-track">
            <span class="marquee-text">
                🐯 ParsSpeed — Açık Kaynak İnternet Hız Testi — İndirme & Yükleme Hızı — Ping & Jitter — Bufferbloat Analizi — DNS Çözümleme — Oyun Uygunluğu — Yayın Uygunluğu — Cloudflare Altyapısı — Tamamen Ücretsiz — Hiçbir ISS'ye Bağlı Değil — Tarafsız Sonuçlar — 
                🐯 ParsSpeed — Açık Kaynak İnternet Hız Testi — İndirme & Yükleme Hızı — Ping & Jitter — Bufferbloat Analizi — DNS Çözümleme — Oyun Uygunluğu — Yayın Uygunluğu — Cloudflare Altyapısı — Tamamen Ücretsiz — Hiçbir ISS'ye Bağlı Değil — Tarafsız Sonuçlar — 
            </span>
        </div>
    </div>

    <div id="solutionsModal" class="modal" onclick="if(event.target === this) closeModal()">
        <div class="modal-box" onclick="event.stopPropagation()">
            <div class="modal-head">
                <h3 data-i18n="modal.title">Çözüm Önerileri</h3>
                <button class="modal-x" onclick="closeModal()">×</button>
            </div>
            <div class="modal-content" id="modalBody"></div>
        </div>
    </div>

    <script src="assets/js/lang.js"></script>
    <script src="assets/js/main.js"></script>
    <script>
        document.getElementById('startTest').addEventListener('click', startFullTest);
        
        const retestBtn = document.getElementById('retestBtn');
        if (retestBtn) {
            retestBtn.addEventListener('click', startFullTest);
        }
        
        let realIP = '';
        let ipVisible = false;
        
        fetch('?action=ipinfo')
            .then(r => r.json())
            .then(data => {
                realIP = data.ip || '-';
                userInfo = {
                    ip: data.ip,
                    isp: data.isp,
                    city: data.city,
                    country: data.country
                };
                document.getElementById('userIP').textContent = '•••••••••••';
                document.getElementById('userISP').textContent = data.isp || '-';
                document.getElementById('userLocation').textContent = 
                    (data.city && data.country) ? `${data.city}, ${data.country}` : '-';
            })
            .catch(() => {
                realIP = '-';
            });
        
        function toggleIP() {
            const ipEl = document.getElementById('userIP');
            const btn = document.getElementById('ipToggle');
            ipVisible = !ipVisible;
            
            if (ipVisible) {
                ipEl.textContent = realIP;
                ipEl.classList.remove('hidden');
                btn.textContent = i18n.t('header.hide');
            } else {
                ipEl.textContent = '•••••••••••';
                ipEl.classList.add('hidden');
                btn.textContent = i18n.t('header.show');
            }
        }
        
        const urlParams = new URLSearchParams(window.location.search);
        const sharedTestId = urlParams.get('t');
        if (sharedTestId) {
            loadSharedTest(sharedTestId);
        }
        
        initLanguage();
    </script>
</body>
</html>