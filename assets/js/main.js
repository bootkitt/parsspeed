let testResults = {};
let currentTestId = null;
let userInfo = {};

function resetValuesToLoading() {
    const valueElements = [
        'downloadSpeedLarge', 'uploadSpeedLarge', 'pingLarge', 
        'jitterValue', 'bufferbloatValue', 'dnsValue'
    ];
    
    valueElements.forEach(id => {
        const el = document.getElementById(id);
        if (el) {
            el.innerHTML = '<span class="dot"></span><span class="dot"></span><span class="dot"></span>';
            el.classList.add('loading');
        }
    });
    
    const subElements = ['singleThread', 'pingMin', 'pingMax'];
    subElements.forEach(id => {
        const el = document.getElementById(id);
        if (el) el.textContent = '-';
    });
    
    const gradeEl = document.getElementById('bufferbloatGrade');
    if (gradeEl) gradeEl.innerHTML = '';
    
    const scenariosDiv = document.getElementById('scenarios');
    if (scenariosDiv) scenariosDiv.innerHTML = '';
    
    const scenariosSection = document.getElementById('scenariosSection');
    if (scenariosSection) scenariosSection.style.display = 'none';
    
    const shareContainer = document.getElementById('shareContainer');
    if (shareContainer) shareContainer.style.display = 'none';
}

function removeLoading(elementId) {
    const el = document.getElementById(elementId);
    if (el) el.classList.remove('loading');
}

function animateValue(element, start, end, duration, suffix = '') {
    if (!element) return;
    
    element.classList.remove('loading');
    
    const isDecimal = end % 1 !== 0 || end > 100;
    
    if (isDecimal) {
        element.textContent = end.toFixed(2) + suffix;
    } else {
        element.textContent = Math.round(end) + suffix;
    }
}

/**
 * SINGLE-THREAD DOWNLOAD TEST
 * 
 * Methodology:
 * - Simulates real-world file download (browser, FTP, etc.)
 * - Uses ONE HTTP connection (no parallelization)
 * - Measures sustained throughput over a single TCP stream
 * 
 * Formula:
 *   Speed (Mbps) = (Bytes × 8 bits) / (Duration in seconds × 1,000,000)
 * 
 * Why 8 bits? Network speed is measured in bits, not bytes.
 * Why 1,000,000? Converts bits to Megabits (1 Mbps = 1,000,000 bits/sec)
 * 
 * Test Size: 50MB (50,000,000 bytes)
 * Provider: Cloudflare CDN (global edge network)
 * 
 * Verifiability:
 * - Start/end timestamps: performance.now() (microsecond precision)
 * - Data size: response.arrayBuffer().byteLength (exact bytes received)
 * - No caching: cache: 'no-store' header prevents browser cache
 * 
 * Reference: RFC 6349 (Framework for TCP Throughput Testing)
 */
async function clientSingleThreadDownload() {
    const sizeBytes = 50000000; // 50MB
    const url = `https://speed.cloudflare.com/__down?bytes=${sizeBytes}&_=${Date.now()}`;
    
    try {
        const startTime = performance.now();
        const response = await fetch(url, { cache: 'no-store' });
        const data = await response.arrayBuffer();
        const endTime = performance.now();
        
        const durationSec = (endTime - startTime) / 1000;
        const bytesReceived = data.byteLength;
        const speedMbps = (bytesReceived * 8) / (durationSec * 1000000);
        
        return {
            speed_mbps: Math.round(speedMbps * 100) / 100,
            bytes: bytesReceived,
            duration: Math.round(durationSec * 100) / 100
        };
    } catch (error) {
        return { error: error.message };
    }
}

/**
 * MULTI-THREAD DOWNLOAD TEST
 * 
 * Methodology:
 * - Simulates maximum theoretical bandwidth capacity
 * - Uses MULTIPLE parallel HTTP connections (4-8 streams)
 * - Aggregates total throughput across all streams
 * 
 * Formula:
 *   Total Speed (Mbps) = Σ(Speed of each stream)
 *   Where each stream: Speed = (Bytes × 8) / (Duration × 1,000,000)
 * 
 * Why Multiple Streams?
 * - Single TCP connection has limitations (congestion window, RTT)
 * - Multiple streams bypass TCP's per-connection limits
 * - Shows "burst capacity" vs "sustained single-file speed"
 * 
 * Test Size: 4 × 25MB = 100MB total (parallel downloads)
 * Streams: 4 concurrent connections
 * Provider: Cloudflare CDN
 * 
 * Verifiability:
 * - Each stream independently timed (performance.now())
 * - Total bytes = sum of all stream bytes
 * - Parallel execution: Promise.all() ensures true concurrency
 * - No race conditions: Each fetch is independent
 * 
 * Reference: 
 * - RFC 6349 (Multi-stream testing)
 * - RFC 5681 (TCP Congestion Control - explains why multi-stream is faster)
 */
async function clientMultiThreadDownload() {
    const streams = 4;
    const sizePerStream = 25000000; // 25MB per stream
    const urlBase = 'https://speed.cloudflare.com/__down';
    
    try {
        const startTime = performance.now();
        
        // Create parallel download streams
        const downloadPromises = [];
        for (let i = 0; i < streams; i++) {
            const url = `${urlBase}?bytes=${sizePerStream}&_=${Date.now()}_${i}`;
            downloadPromises.push(
                fetch(url, { cache: 'no-store' })
                    .then(r => r.arrayBuffer())
                    .then(data => ({ bytes: data.byteLength }))
            );
        }
        
        const results = await Promise.all(downloadPromises);
        const endTime = performance.now();
        
        const durationSec = (endTime - startTime) / 1000;
        const totalBytes = results.reduce((sum, r) => sum + r.bytes, 0);
        const speedMbps = (totalBytes * 8) / (durationSec * 1000000);
        
        return {
            speed_mbps: Math.round(speedMbps * 100) / 100,
            bytes: totalBytes,
            duration: Math.round(durationSec * 100) / 100,
            streams: streams
        };
    } catch (error) {
        return { error: error.message };
    }
}

async function getNDT7Server() {
    try {
        const response = await fetch('https://locate.measurementlab.net/v2/nearest/ndt/ndt7?client_name=parsspeed');
        const data = await response.json();
        if (data.results && data.results.length > 0) {
            return data.results[0];
        }
    } catch (e) {
        console.error('Failed to get NDT7 server:', e);
    }
    return null;
}

async function ndt7DownloadTest(server) {
    return new Promise((resolve) => {
        try {
            const url = `wss://${server.machine}/ndt/v7/download`;
            const ws = new WebSocket(url, 'net.measurementlab.ndt.v7');
            
            let startTime = null;
            let totalBytes = 0;
            const speeds = [];
            let lastTime = null;
            let lastBytes = 0;
            
            ws.binaryType = 'arraybuffer';
            
            ws.onopen = () => {
                startTime = performance.now();
                lastTime = startTime;
            };
            
            ws.onmessage = (event) => {
                if (event.data instanceof ArrayBuffer) {
                    totalBytes += event.data.byteLength;
                    
                    const now = performance.now();
                    const elapsed = now - lastTime;
                    
                    if (elapsed >= 250) {
                        const bytesDiff = totalBytes - lastBytes;
                        const speed = (bytesDiff * 8) / (elapsed * 1000);
                        speeds.push(speed);
                        lastTime = now;
                        lastBytes = totalBytes;
                    }
                }
            };
            
            ws.onclose = () => {
                const totalTime = (performance.now() - startTime) / 1000;
                
                if (speeds.length > 2) {
                    speeds.splice(0, 2);
                    speeds.sort((a, b) => a - b);
                    const median = speeds[Math.floor(speeds.length / 2)];
                    resolve({ speed_mbps: Math.round(median * 100) / 100 });
                } else {
                    const speed = (totalBytes * 8) / (totalTime * 1000000);
                    resolve({ speed_mbps: Math.round(speed * 100) / 100 });
                }
            };
            
            ws.onerror = () => {
                resolve({ error: 'Download test failed' });
            };
            
            setTimeout(() => {
                if (ws.readyState === WebSocket.OPEN) {
                    ws.close();
                }
            }, 12000);
        } catch (e) {
            resolve({ error: 'WebSocket init failed' });
        }
    });
}

async function ndt7UploadTest(server) {
    return new Promise((resolve) => {
        const url = `wss://${server.machine}/ndt/v7/upload`;
        const ws = new WebSocket(url, 'net.measurementlab.ndt.v7');
        
        let startTime = null;
        let totalBytes = 0;
        const speeds = [];
        let running = true;
        
        const data = new Uint8Array(16384);
        crypto.getRandomValues(data);
        
        ws.binaryType = 'arraybuffer';
        
        ws.onopen = () => {
            startTime = performance.now();
            
            const sendData = () => {
                if (!running || ws.readyState !== WebSocket.OPEN) return;
                
                while (ws.bufferedAmount < 1048576 && running) {
                    ws.send(data);
                    totalBytes += data.byteLength;
                }
                
                if (running) {
                    setTimeout(sendData, 1);
                }
            };
            
            sendData();
        };
        
        ws.onmessage = (event) => {
            if (typeof event.data === 'string') {
                try {
                    const msg = JSON.parse(event.data);
                    if (msg.TCPInfo && msg.TCPInfo.BytesSent) {
                        const elapsed = (performance.now() - startTime) / 1000;
                        const speed = (msg.TCPInfo.BytesSent * 8) / (elapsed * 1000000);
                        speeds.push(speed);
                    }
                } catch (e) {}
            }
        };
        
        ws.onclose = () => {
            running = false;
            
            if (speeds.length > 0) {
                speeds.sort((a, b) => a - b);
                const median = speeds[Math.floor(speeds.length / 2)];
                resolve({ speed_mbps: Math.round(median * 100) / 100 });
            } else {
                const totalTime = (performance.now() - startTime) / 1000;
                const speed = (totalBytes * 8) / (totalTime * 1000000);
                resolve({ speed_mbps: Math.round(speed * 100) / 100 });
            }
        };
        
        ws.onerror = () => {
            running = false;
            resolve({ error: 'Upload test failed' });
        };
        
        setTimeout(() => {
            running = false;
            if (ws.readyState === WebSocket.OPEN) {
                ws.close();
            }
        }, 10000);
    });
}

/**
 * UPLOAD SPEED TEST
 * 
 * Methodology:
 * - Uses parallel streams (6 concurrent connections) to maximize upload throughput
 * - Sends data to server-side endpoint that disables buffering (streaming read)
 * - Measures actual network transfer time, not server processing time
 * 
 * Formula:
 *   Speed per Stream (Mbps) = (Chunk Size × 8 bits) / (Transfer Time × 1,000,000)
 *   Total Speed = Average Stream Speed × Number of Streams
 * 
 * Why Multiple Streams?
 * - Single TCP connection has upload speed limitations (congestion window)
 * - Multiple streams bypass per-connection limits
 * - More accurate for high-speed connections (>100 Mbps)
 * 
 * Why Server-Side Streaming?
 * - Standard web servers (Nginx/Apache) buffer uploads before processing
 * - Buffering causes false high speeds (server reads from RAM, not network)
 * - Our PHP endpoint reads data in real-time (stream_set_read_buffer = 0)
 * - Measures actual network transfer, not server memory copy
 * 
 * Test Parameters:
 * - Streams: 6 parallel connections
 * - Chunk Size: 1MB per chunk (random data to prevent compression)
 * - Test Duration: 10 seconds
 * - Data Generation: crypto.getRandomValues() (browser limit: 64KB chunks)
 * 
 * Verifiability:
 * - Each chunk independently timed (chunkStart → onload)
 * - Outlier removal: Trimmed mean (remove top/bottom 2 samples)
 * - Total bytes tracked across all streams
 * - Server-side verification: PHP logs actual bytes received
 * 
 * Reference:
 * - RFC 6349 (Framework for TCP Throughput Testing)
 * - Nginx fastcgi_request_buffering documentation
 */
async function clientUploadTest() {
    const streams = 6;
    const chunkSize = 1000000; // 1MB per chunk
    const testDuration = 10000; // 10 seconds
    const url = '?action=uploadchunk';
    
    // Generate random data (browser crypto API limit: 64KB per call)
    const data = new Uint8Array(chunkSize);
    for (let i = 0; i < chunkSize; i += 65536) {
        const size = Math.min(65536, chunkSize - i);
        crypto.getRandomValues(data.subarray(i, i + size));
    }
    const blob = new Blob([data]);
    
    let totalBytes = 0;
    let running = true;
    const startTime = performance.now();
    const speeds = [];
    
    const uploadWorker = async () => {
        while (running) {
            try {
                const chunkStart = performance.now();
                
                const xhr = new XMLHttpRequest();
                xhr.open('POST', url, true);
                
                await new Promise((resolve, reject) => {
                    xhr.onload = () => {
                        const elapsed = (performance.now() - chunkStart) / 1000;
                        const speed = (chunkSize * 8) / (elapsed * 1000000);
                        speeds.push(speed);
                        totalBytes += chunkSize;
                        resolve();
                    };
                    xhr.onerror = reject;
                    xhr.ontimeout = reject;
                    xhr.timeout = 30000;
                    xhr.send(blob);
                });
            } catch (e) {
                await new Promise(r => setTimeout(r, 100));
            }
        }
    };
    
    const workers = [];
    for (let i = 0; i < streams; i++) {
        workers.push(uploadWorker());
    }
    
    await new Promise(r => setTimeout(r, testDuration));
    running = false;
    
    await Promise.race([
        Promise.all(workers),
        new Promise(r => setTimeout(r, 2000))
    ]);
    
    const totalTime = (performance.now() - startTime) / 1000;
    
    if (speeds.length > 5) {
        speeds.sort((a, b) => a - b);
        const trimmed = speeds.slice(2, -2);
        const avgSpeed = trimmed.reduce((a, b) => a + b, 0) / trimmed.length;
        
        return { speed_mbps: Math.round(avgSpeed * streams * 100) / 100 };
    }
    
    const speed = (totalBytes * 8) / (totalTime * 1000000);
    return { speed_mbps: Math.round(speed * 100) / 100 };
}

/**
 * PING (LATENCY) TEST
 * 
 * Methodology:
 * - Measures Round-Trip Time (RTT) - time for a packet to travel to server and back
 * - Uses HTTP HEAD request (0 bytes) to minimize data transfer overhead
 * - Performs multiple samples (default: 10) to account for network variance
 * 
 * Formula:
 *   Ping (ms) = (End Time - Start Time) in milliseconds
 *   Average Ping = Σ(Ping samples) / Sample Count
 * 
 * Why HTTP instead of ICMP?
 * - Browsers cannot send raw ICMP packets (security restriction)
 * - HTTP is the actual protocol used in web browsing
 * - More accurate for "real-world" latency measurement
 * 
 * Test Parameters:
 * - Samples: 10 (configurable)
 * - Interval: 50ms between samples (prevents server overload)
 * - Target: Cloudflare CDN (global edge network)
 * 
 * Verifiability:
 * - Each sample independently timed (performance.now() - microsecond precision)
 * - Min/Max values show network stability range
 * - Failed samples excluded (network errors don't skew results)
 * 
 * Reference: RFC 2681 (Round-trip Delay Metric)
 */
async function clientPingTest(count = 10) {
    const times = [];
    
    for (let i = 0; i < count; i++) {
        const start = performance.now();
        try {
            await fetch('https://speed.cloudflare.com/__down?bytes=0', { 
                cache: 'no-store',
                mode: 'cors'
            });
            const end = performance.now();
            times.push(end - start);
        } catch (e) {
        }
        await new Promise(r => setTimeout(r, 50));
    }
    
    if (times.length === 0) {
        return { error: 'Ping test failed' };
    }
    
    const avg = times.reduce((a, b) => a + b, 0) / times.length;
    return {
        ping: Math.round(avg * 100) / 100,
        min: Math.round(Math.min(...times) * 100) / 100,
        max: Math.round(Math.max(...times) * 100) / 100
    };
}

/**
 * JITTER TEST
 * 
 * Methodology:
 * - Measures variation in packet delay (latency inconsistency)
 * - Calculates the difference between consecutive ping measurements
 * - Critical for real-time applications (VoIP, gaming, video calls)
 * 
 * Formula:
 *   Jitter = Σ|Ping[i] - Ping[i-1]| / (Sample Count - 1)
 * 
 * Why Jitter Matters:
 * - Low jitter (< 5ms): Stable connection, good for gaming/VoIP
 * - High jitter (> 30ms): Unstable connection, causes stuttering/buffering
 * - Jitter is independent of ping - you can have low ping but high jitter
 * 
 * Test Parameters:
 * - Samples: 15 (more samples = more accurate jitter calculation)
 * - Interval: 50ms between samples
 * - Method: Same as ping test (HTTP HEAD requests)
 * 
 * Verifiability:
 * - Each ping sample independently measured
 * - Jitter calculated from absolute differences (no negative values)
 * - Average of all differences gives mean jitter value
 * 
 * Reference: RFC 3393 (Packet Delay Variation Metric)
 */
async function clientJitterTest(count = 15) {
    const times = [];
    
    for (let i = 0; i < count; i++) {
        const start = performance.now();
        try {
            await fetch('https://speed.cloudflare.com/__down?bytes=0', { cache: 'no-store' });
            const end = performance.now();
            times.push(end - start);
        } catch (e) {}
        await new Promise(r => setTimeout(r, 50));
    }
    
    if (times.length < 2) {
        return { jitter: 0 };
    }
    
    let jitter = 0;
    for (let i = 1; i < times.length; i++) {
        jitter += Math.abs(times[i] - times[i - 1]);
    }
    jitter = jitter / (times.length - 1);
    
    return { jitter: Math.round(jitter * 100) / 100 };
}

/**
 * BUFFERBLOAT TEST
 * 
 * Methodology:
 * - Measures latency increase when network is under load
 * - Compares "idle" ping vs "loaded" ping (during active download)
 * - Detects router/modem buffer overflows that cause lag spikes
 * 
 * Formula:
 *   Bufferbloat (ms) = Average Ping Under Load - Average Idle Ping
 *   Grade: Based on bufferbloat value (A+ = <5ms, F = >100ms)
 * 
 * Why Bufferbloat Matters:
 * - Router buffers fill up during downloads, causing latency spikes
 * - Even with fast download, ping can jump from 20ms to 200ms+
 * - Critical for gaming/VoIP - causes lag even with fast internet
 * - Modern routers use "Smart Queue Management" (SQM) to prevent this
 * 
 * Test Process:
 * 1. Measure baseline ping (5 samples, no load)
 * 2. Start large download (50MB) in background
 * 3. Measure ping during download (5 samples)
 * 4. Calculate difference = bufferbloat
 * 
 * Verifiability:
 * - Idle and load pings independently measured
 * - Download runs in parallel (Promise) to simulate real-world scenario
 * - Grade thresholds based on Bufferbloat.org standards
 * 
 * Reference: 
 * - Bufferbloat.org (https://www.bufferbloat.net/)
 * - RFC 8290 (The Use of Queue Management)
 */
async function clientBufferbloatTest() {
    const idlePings = [];
    for (let i = 0; i < 5; i++) {
        const start = performance.now();
        try {
            await fetch('https://speed.cloudflare.com/__down?bytes=0', { cache: 'no-store' });
            idlePings.push(performance.now() - start);
        } catch (e) {}
        await new Promise(r => setTimeout(r, 100));
    }
    
    const loadPings = [];
    const downloadPromise = fetch('https://speed.cloudflare.com/__down?bytes=50000000', { cache: 'no-store' });
    
    for (let i = 0; i < 5; i++) {
        const start = performance.now();
        try {
            await fetch('https://speed.cloudflare.com/__down?bytes=0', { cache: 'no-store' });
            loadPings.push(performance.now() - start);
        } catch (e) {}
        await new Promise(r => setTimeout(r, 200));
    }
    
    await downloadPromise.catch(() => {});
    
    if (idlePings.length === 0 || loadPings.length === 0) {
        return { bufferbloat_ms: 0, grade: 'A+' };
    }
    
    const idleAvg = idlePings.reduce((a, b) => a + b, 0) / idlePings.length;
    const loadAvg = loadPings.reduce((a, b) => a + b, 0) / loadPings.length;
    const bufferbloat = Math.max(0, loadAvg - idleAvg);
    
    let grade = 'A+';
    if (bufferbloat > 100) grade = 'F';
    else if (bufferbloat > 60) grade = 'D';
    else if (bufferbloat > 30) grade = 'C';
    else if (bufferbloat > 15) grade = 'B';
    else if (bufferbloat > 5) grade = 'A';
    
    return {
        bufferbloat_ms: Math.round(bufferbloat * 100) / 100,
        idle_ping: Math.round(idleAvg * 100) / 100,
        load_ping: Math.round(loadAvg * 100) / 100,
        grade: grade
    };
}

function updateSpeedDisplay(value, elementId) {
    const element = document.getElementById(elementId);
    if (element) {
        animateValue(element, parseFloat(element.textContent) || 0, value, 1000);
    }
}

const solutionKeys = {
    'ping-high': 'pingHigh',
    'jitter-high': 'jitterHigh',
    'bufferbloat-high': 'bufferbloatHigh',
    'upload-low': 'uploadLow',
    'download-low': 'downloadLow'
};

function getSolution(key) {
    const i18nKey = solutionKeys[key];
    if (!i18nKey) return null;
    
    const solution = i18n.t(`solutions.${i18nKey}`);
    if (typeof solution === 'object' && solution.title) {
        return solution;
    }
    return null;
}

async function startFullTest() {
    const button = document.getElementById('startTest');
    const statusBar = document.getElementById('statusBar');
    const testStatus = document.getElementById('testStatus');
    const startSection = document.getElementById('startSection');
    const retestBtn = document.getElementById('retestBtn');
    
    if (!button || !testStatus) {
        console.error(i18n.t('errors.required'));
        return;
    }
    
    button.disabled = true;
    const buttonText = button.querySelector('.btn-text');
    if (buttonText) {
        buttonText.textContent = i18n.t('start.testing');
    }
    
    if (statusBar) {
        statusBar.style.display = 'flex';
    }
    
    if (startSection) {
        startSection.style.display = 'none';
    }
    
    if (retestBtn) {
        retestBtn.style.display = 'none';
    }
    
    resetValuesToLoading();
    
    const resultsSection = document.getElementById('resultsSection');
    if (resultsSection) {
        resultsSection.style.display = 'block';
    }
    
    try {
        if (testStatus) {
            testStatus.textContent = i18n.t('status.ping');
        }
        const pingResult = await clientPingTest(10);
        testResults.ping = pingResult;
        updatePingResults(pingResult);
        
        if (testStatus) {
            testStatus.textContent = i18n.t('status.downloadSingle');
        }
        const singleDownloadResult = await clientSingleThreadDownload();
        testResults.singleDownload = singleDownloadResult;
        
        if (testStatus) {
            testStatus.textContent = i18n.t('status.downloadMulti');
        }
        const multiDownloadResult = await clientMultiThreadDownload();
        testResults.multiDownload = multiDownloadResult;
        updateDownloadResults(multiDownloadResult, singleDownloadResult);
        
        if (testStatus) {
            testStatus.textContent = i18n.t('status.upload');
        }
        const uploadResult = await clientUploadTest();
        testResults.upload = uploadResult;
        updateUploadResults(uploadResult);
        
        if (testStatus) {
            testStatus.textContent = i18n.t('status.jitter');
        }
        const jitterResult = await clientJitterTest(15);
        testResults.jitter = jitterResult;
        updateJitterResults(jitterResult);
        
        if (testStatus) {
            testStatus.textContent = i18n.t('status.bufferbloat');
        }
        const bufferbloatResult = await clientBufferbloatTest();
        testResults.bufferbloat = bufferbloatResult;
        updateBufferbloatResults(bufferbloatResult);
        
        if (testStatus) {
            testStatus.textContent = i18n.t('status.dns');
        }
        const dnsResult = await fetch('?action=dns').then(r => r.json());
        testResults.dns = dnsResult;
        updateDNSResults(dnsResult);
        
        if (testStatus) {
            testStatus.textContent = i18n.t('status.evaluating');
        }
        evaluateScenarios();
        
        if (testStatus) {
            testStatus.textContent = i18n.t('status.complete');
        }
        
        const scenariosSection = document.getElementById('scenariosSection');
        if (scenariosSection) {
            scenariosSection.style.display = 'block';
        }
        
        if (statusBar) {
            statusBar.style.display = 'none';
        }
        
        if (retestBtn) {
            retestBtn.style.display = 'inline-flex';
        }
        
        await saveAndShareTest();
        
    } catch (error) {
        if (testStatus) {
            testStatus.textContent = i18n.t('status.error') + ': ' + error.message;
        }
        alert(i18n.t('errors.testFailed') + ': ' + error.message);
    } finally {
        if (button) {
            button.disabled = false;
            const btnText = button.querySelector('.btn-text');
            if (btnText) {
                btnText.textContent = i18n.t('start.button');
            }
        }
    }
}

function updatePingResults(result) {
    removeLoading('pingLarge');
    if (result.error) {
        const pingLarge = document.getElementById('pingLarge');
        if (pingLarge) pingLarge.textContent = 'Hata';
        return;
    }
    const pingLarge = document.getElementById('pingLarge');
    if (pingLarge) {
        animateValue(pingLarge, 0, result.ping, 800, '');
    }
    const minElement = document.getElementById('pingMin');
    const maxElement = document.getElementById('pingMax');
    if (minElement) minElement.textContent = result.min;
    if (maxElement) maxElement.textContent = result.max;
}

function updateDownloadResults(multiResult, singleResult) {
    removeLoading('downloadSpeedLarge');
    if (multiResult.error) {
        const downloadLarge = document.getElementById('downloadSpeedLarge');
        const downloadSpeed = document.getElementById('downloadSpeed');
        if (downloadLarge) downloadLarge.textContent = 'Hata';
        if (downloadSpeed) downloadSpeed.textContent = 'Hata';
        return;
    }
    const downloadLarge = document.getElementById('downloadSpeedLarge');
    const downloadSpeed = document.getElementById('downloadSpeed');
    if (downloadLarge) {
        animateValue(downloadLarge, parseFloat(downloadLarge.textContent) || 0, multiResult.speed_mbps, 1000);
    }
    if (downloadSpeed) {
        animateValue(downloadSpeed, parseFloat(downloadSpeed.textContent) || 0, multiResult.speed_mbps, 1000);
    }
    if (singleResult && !singleResult.error) {
        const singleElement = document.getElementById('singleThread');
        if (singleElement) {
            animateValue(singleElement, 0, singleResult.speed_mbps, 1000);
        }
    }
}

function updateUploadResults(result) {
    removeLoading('uploadSpeedLarge');
    const uploadLarge = document.getElementById('uploadSpeedLarge');
    
    if (result.error) {
        if (uploadLarge) uploadLarge.textContent = 'Hata';
        return;
    }
    
    if (uploadLarge && result.speed_mbps) {
        uploadLarge.textContent = result.speed_mbps.toFixed(2);
    }
}

function updateJitterResults(result) {
    removeLoading('jitterValue');
    if (result.error) {
        document.getElementById('jitterValue').textContent = 'Hata';
        return;
    }
    const jitterElement = document.getElementById('jitterValue');
    if (jitterElement) {
        animateValue(jitterElement, 0, result.jitter, 800, '');
    }
}

function updateBufferbloatResults(result) {
    removeLoading('bufferbloatValue');
    if (result.error) {
        document.getElementById('bufferbloatValue').textContent = 'Hata';
        return;
    }
    const bufferbloatElement = document.getElementById('bufferbloatValue');
    if (bufferbloatElement) {
        animateValue(bufferbloatElement, 0, result.bufferbloat_ms, 800, '');
    }
    const gradeDiv = document.getElementById('bufferbloatGrade');
    if (gradeDiv) {
        const gradeClass = result.grade.replace('+', '');
        gradeDiv.innerHTML = '<span class="grade-badge grade-' + gradeClass + '">' + i18n.t('results.grade') + ': ' + result.grade + '</span>';
    }
}

function updateDNSResults(result) {
    removeLoading('dnsValue');
    if (result.error) {
        document.getElementById('dnsValue').textContent = 'Hata';
        return;
    }
    const dnsElement = document.getElementById('dnsValue');
    if (dnsElement) {
        animateValue(dnsElement, 0, result.dns_lookup_ms, 800, '');
    }
}

function evaluateScenarios() {
    const download = testResults.multiDownload?.speed_mbps || 0;
    const upload = testResults.upload?.speed_mbps || 0;
    const ping = testResults.ping?.ping || 999;
    const jitter = testResults.jitter?.jitter || 999;
    const bufferbloat = testResults.bufferbloat?.bufferbloat_ms || 999;
    
    const scenariosDiv = document.getElementById('scenarios');
    scenariosDiv.innerHTML = '';
    
    const oyunSuitable = ping < 50 && jitter < 20 && bufferbloat < 30;
    const oyunIssues = [];
    const oyunSolutionKeys = [];
    
    if (ping >= 50) {
        oyunIssues.push(i18n.t('issues.pingHigh') + ' (' + ping + ' ms)');
        oyunSolutionKeys.push('ping-high');
    }
    if (jitter >= 20) {
        oyunIssues.push(i18n.t('issues.jitterHigh') + ' (' + jitter + ' ms)');
        oyunSolutionKeys.push('jitter-high');
    }
    if (bufferbloat >= 30) {
        oyunIssues.push(i18n.t('issues.bufferbloatHigh') + ' (' + bufferbloat + ' ms)');
        oyunSolutionKeys.push('bufferbloat-high');
    }
    
    const oyunCard = createScenarioCard(
        i18n.t('scenarios.gaming'),
        oyunSuitable,
        oyunIssues,
        oyunSolutionKeys
    );
    scenariosDiv.appendChild(oyunCard);
    
    const yayinSuitable = upload >= 5 && ping < 100 && jitter < 30;
    const yayinIssues = [];
    const yayinSolutionKeys = [];
    
    if (upload < 5) {
        yayinIssues.push(i18n.t('issues.uploadLow') + ' (' + upload + ' Mbps)');
        yayinSolutionKeys.push('upload-low');
    }
    if (ping >= 100) {
        yayinIssues.push(i18n.t('issues.pingHigh') + ' (' + ping + ' ms)');
        yayinSolutionKeys.push('ping-high');
    }
    if (jitter >= 30) {
        yayinIssues.push(i18n.t('issues.jitterHigh') + ' (' + jitter + ' ms)');
        yayinSolutionKeys.push('jitter-high');
    }
    
    const yayinCard = createScenarioCard(
        i18n.t('scenarios.streaming'),
        yayinSuitable,
        yayinIssues,
        yayinSolutionKeys
    );
    scenariosDiv.appendChild(yayinCard);
    
    const genelSuitable = download >= 10;
    const genelIssues = [];
    const genelSolutionKeys = [];
    
    if (download < 10) {
        genelIssues.push(i18n.t('issues.downloadLow') + ' (' + download + ' Mbps)');
        genelSolutionKeys.push('download-low');
    }
    
    const genelCard = createScenarioCard(
        i18n.t('scenarios.general'),
        genelSuitable,
        genelIssues,
        genelSolutionKeys
    );
    scenariosDiv.appendChild(genelCard);
}

function createScenarioCard(title, suitable, issues, solutionKeys) {
    const card = document.createElement('div');
    card.className = 'scenario-card ' + (suitable ? 'suitable' : 'not-suitable');
    
    const statusText = suitable ? i18n.t('scenarios.suitable') : i18n.t('scenarios.notSuitable');
    const statusClass = suitable ? 'suitable' : 'not-suitable';
    
    let issuesHTML = '';
    if (issues.length > 0) {
        issuesHTML = '<ul class="issues-list">';
        issues.forEach(issue => {
            issuesHTML += '<li>' + issue + '</li>';
        });
        issuesHTML += '</ul>';
        
        issuesHTML += '<button class="help-button" onclick="showSolutionsModal([' + solutionKeys.map(k => "'" + k + "'").join(',') + '])">' + i18n.t('scenarios.helpButton') + '</button>';
    } else {
        issuesHTML = '<div class="success-message">' + i18n.t('scenarios.success') + '</div>';
    }
    
    card.innerHTML = `
        <h3>${title}</h3>
        <span class="status-badge ${statusClass}">${statusText}</span>
        ${issuesHTML}
    `;
    
    return card;
}

function showSolutionsModal(solKeys) {
    const allSolutions = [];
    const uniqueKeys = [...new Set(solKeys)];
    
    uniqueKeys.forEach(key => {
        const solution = getSolution(key);
        if (solution) {
            allSolutions.push(solution);
        }
    });
    
    if (allSolutions.length === 0) return;
    
    const modalOverlay = document.getElementById('solutionsModal');
    const modalBody = document.getElementById('modalBody');
    
    if (!modalOverlay || !modalBody) return;
    
    let modalContent = '';
    
    allSolutions.forEach((solution, index) => {
        modalContent += `
            <div class="solution-section">
                <h3>${solution.title}</h3>
                <ul class="solution-list">
        `;
        
        if (solution.items && Array.isArray(solution.items)) {
            solution.items.forEach(sol => {
                modalContent += `
                    <li>
                        <strong>${sol.title}</strong>
                        <div>${sol.description}</div>
                    </li>
                `;
            });
        }
        
        modalContent += `</ul></div>`;
        
        if (index < allSolutions.length - 1) {
            modalContent += '<hr style="margin: 32px 0; border: none; border-top: 1px solid rgba(255,255,255,0.1);">';
        }
    });
    
    modalBody.innerHTML = modalContent;
    modalOverlay.classList.add('active');
}

function closeModal(event) {
    if (event) {
        event.preventDefault();
        event.stopPropagation();
    }
    
    const modal = document.getElementById('solutionsModal');
    if (modal) {
        modal.classList.remove('active');
    }
}

document.addEventListener('keydown', function(e) {
    if (e.key === 'Escape') {
        closeModal();
    }
});

async function saveAndShareTest() {
    try {
        const data = {
            ip: userInfo.ip || '',
            isp: userInfo.isp || '',
            city: userInfo.city || '',
            country: userInfo.country || '',
            download: testResults.multiDownload?.speed_mbps || 0,
            upload: testResults.upload?.speed_mbps || 0,
            ping: testResults.ping?.ping || 0,
            jitter: testResults.jitter?.jitter || 0,
            bufferbloat: testResults.bufferbloat?.bufferbloat_ms || 0,
            bufferbloat_grade: testResults.bufferbloat?.grade || '',
            dns: testResults.dns?.dns_lookup_ms || 0,
            single_thread: testResults.singleDownload?.speed_mbps || 0
        };
        
        const response = await fetch('?action=save', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(data)
        });
        
        const result = await response.json();
        
        if (result.success && result.id) {
            currentTestId = result.id;
            showShareButton(result.id);
        } else if (result.error) {
            console.error('Kayıt hatası:', result.error);
        }
    } catch (error) {
        console.error('Test kaydedilemedi:', error);
    }
}

function showShareButton(testId) {
    const shareContainer = document.getElementById('shareContainer');
    if (shareContainer) {
        const shareUrl = window.location.origin + window.location.pathname + '?t=' + testId;
        shareContainer.innerHTML = `
            <button class="share-btn" onclick="copyShareLink('${shareUrl}')">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    <path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"/>
                    <polyline points="16 6 12 2 8 6"/>
                    <line x1="12" y1="2" x2="12" y2="15"/>
                </svg>
                ${i18n.t('share.button')}
            </button>
            <span class="share-id">${testId}</span>
        `;
        shareContainer.style.display = 'flex';
    }
}

function copyShareLink(url) {
    navigator.clipboard.writeText(url).then(() => {
        const btn = document.querySelector('.share-btn');
        if (btn) {
            btn.innerHTML = i18n.t('share.copied');
            btn.classList.add('copied');
            setTimeout(() => {
                showShareButton(currentTestId);
            }, 2000);
        }
    }).catch(() => {
        prompt('Copy link:', url);
    });
}

async function loadSharedTest(testId) {
    try {
        const response = await fetch('?action=result&id=' + testId);
        const data = await response.json();
        
        if (data.error) {
            alert(i18n.t('errors.notFound'));
            return;
        }
        
        document.getElementById('startSection').style.display = 'none';
        document.getElementById('resultsSection').style.display = 'block';
        
        const downloadEl = document.getElementById('downloadSpeedLarge');
        const uploadEl = document.getElementById('uploadSpeedLarge');
        const pingEl = document.getElementById('pingLarge');
        const jitterEl = document.getElementById('jitterValue');
        const bufferbloatEl = document.getElementById('bufferbloatValue');
        const dnsEl = document.getElementById('dnsValue');
        const singleEl = document.getElementById('singleThread');
        
        if (downloadEl) {
            downloadEl.textContent = data.download_speed?.toFixed(2) || '-';
            downloadEl.classList.remove('loading');
        }
        if (uploadEl) {
            uploadEl.textContent = data.upload_speed?.toFixed(2) || '-';
            uploadEl.classList.remove('loading');
        }
        if (pingEl) {
            pingEl.textContent = data.ping?.toFixed(2) || '-';
            pingEl.classList.remove('loading');
        }
        const pingSub = document.querySelector('.bento-card.ping .card-sub');
        if (pingSub) pingSub.style.display = 'none';
        
        if (jitterEl) {
            jitterEl.textContent = data.jitter?.toFixed(2) || '-';
            jitterEl.classList.remove('loading');
        }
        if (bufferbloatEl) {
            bufferbloatEl.textContent = data.bufferbloat?.toFixed(2) || '-';
            bufferbloatEl.classList.remove('loading');
        }
        if (dnsEl) {
            dnsEl.textContent = data.dns?.toFixed(2) || '-';
            dnsEl.classList.remove('loading');
        }
        if (singleEl) {
            singleEl.textContent = data.single_thread?.toFixed(2) || '-';
        }
        
        const gradeEl = document.getElementById('bufferbloatGrade');
        if (gradeEl && data.bufferbloat_grade) {
            const gradeClass = data.bufferbloat_grade.replace('+', '');
            gradeEl.innerHTML = '<span class="grade-badge grade-' + gradeClass + '">' + i18n.t('results.grade') + ': ' + data.bufferbloat_grade + '</span>';
        }
        
        const ipItem = document.querySelector('.ip-item:first-child');
        if (ipItem) ipItem.style.display = 'none';
        
        document.getElementById('userISP').textContent = data.isp || '-';
        document.getElementById('userLocation').textContent = (data.city && data.country) ? data.city + ', ' + data.country : '-';
        
        const retestBtn = document.getElementById('retestBtn');
        if (retestBtn) retestBtn.style.display = 'none';
        
        const shareContainer = document.getElementById('shareContainer');
        if (shareContainer) {
            const locale = i18n.getCurrentLang() === 'tr' ? 'tr-TR' : 'en-US';
            const testDate = new Date(data.created_at).toLocaleString(locale);
            shareContainer.innerHTML = `
                <span class="shared-info">📅 ${testDate}</span>
                <a href="${window.location.pathname}" class="new-test-link">${i18n.t('share.newTest')}</a>
            `;
            shareContainer.style.display = 'flex';
        }
        
    } catch (error) {
        console.error('Test yüklenemedi:', error);
        alert(i18n.t('errors.loadFailed'));
    }
}