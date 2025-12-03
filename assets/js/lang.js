// Language Management System
let currentLang = 'tr';
let translations = {};

// Detect browser language
function detectLanguage() {
    const browserLang = navigator.language || navigator.userLanguage;
    const lang = browserLang.split('-')[0].toLowerCase();
    return ['tr', 'en'].includes(lang) ? lang : 'en';
}

// Get saved language or detect
function getSavedLanguage() {
    return localStorage.getItem('parsspeed_lang') || detectLanguage();
}

// Save language preference
function saveLanguage(lang) {
    localStorage.setItem('parsspeed_lang', lang);
}

// Load translations
async function loadTranslations(lang) {
    try {
        const response = await fetch(`lang/${lang}.json`);
        if (!response.ok) throw new Error('Language file not found');
        translations = await response.json();
        currentLang = lang;
        return true;
    } catch (error) {
        console.error('Failed to load translations:', error);
        // Fallback to Turkish
        if (lang !== 'tr') {
            return loadTranslations('tr');
        }
        return false;
    }
}

// Get translation by key path (e.g., "header.ip")
function t(keyPath) {
    const keys = keyPath.split('.');
    let value = translations;
    
    for (const key of keys) {
        if (value && typeof value === 'object' && key in value) {
            value = value[key];
        } else {
            return keyPath; // Return key if not found
        }
    }
    
    return value;
}

// Apply translations to all elements with data-i18n attribute
function applyTranslations() {
    document.querySelectorAll('[data-i18n]').forEach(el => {
        const key = el.getAttribute('data-i18n');
        const translation = t(key);
        if (translation !== key) {
            el.textContent = translation;
        }
    });
    
    // Apply to placeholders
    document.querySelectorAll('[data-i18n-placeholder]').forEach(el => {
        const key = el.getAttribute('data-i18n-placeholder');
        const translation = t(key);
        if (translation !== key) {
            el.placeholder = translation;
        }
    });
    
    // Apply to title
    document.querySelectorAll('[data-i18n-title]').forEach(el => {
        const key = el.getAttribute('data-i18n-title');
        const translation = t(key);
        if (translation !== key) {
            el.title = translation;
        }
    });
    
    // Update page title
    document.title = t('app.title');
    
    // Update language selector
    updateLangSelector();
    
    // Update dynamic elements (shared test page)
    const newTestLink = document.querySelector('.new-test-link');
    if (newTestLink) {
        newTestLink.textContent = t('share.newTest');
    }
    
    // Update share button if exists
    const shareBtn = document.querySelector('.share-btn');
    if (shareBtn && !shareBtn.classList.contains('copied')) {
        const svg = shareBtn.querySelector('svg');
        const svgHtml = svg ? svg.outerHTML : '';
        shareBtn.innerHTML = svgHtml + ' ' + t('share.button');
    }
    
    // Update retest button
    const retestBtn = document.getElementById('retestBtn');
    if (retestBtn) {
        retestBtn.innerHTML = '🔄 <span data-i18n="header.retest">' + t('header.retest') + '</span>';
    }
    
    // Update IP toggle button
    const ipToggle = document.getElementById('ipToggle');
    if (ipToggle) {
        const isHidden = document.getElementById('userIP')?.classList.contains('hidden');
        ipToggle.textContent = isHidden ? t('header.show') : t('header.hide');
    }
    
    // Update grade text
    const gradeBadge = document.querySelector('.grade-badge');
    if (gradeBadge) {
        const gradeText = gradeBadge.textContent;
        const gradeValue = gradeText.split(':')[1]?.trim();
        if (gradeValue) {
            gradeBadge.textContent = t('results.grade') + ': ' + gradeValue;
        }
    }
    
    // Re-evaluate scenarios if test results exist (to update language)
    if (typeof testResults !== 'undefined' && testResults.multiDownload) {
        if (typeof evaluateScenarios === 'function') {
            evaluateScenarios();
        }
    }
    
    // Update test status if visible
    const statusBar = document.getElementById('statusBar');
    const testStatus = document.getElementById('testStatus');
    if (statusBar && statusBar.style.display !== 'none' && testStatus) {
        // Status is visible, might need update - but we can't know which step
        // Just leave it as is during test
    }
}

// Update language selector display
function updateLangSelector() {
    const selector = document.getElementById('langSelector');
    if (selector) {
        selector.textContent = currentLang.toUpperCase();
    }
}

// Switch language
async function switchLanguage(lang) {
    if (lang === currentLang) return;
    
    const success = await loadTranslations(lang);
    if (success) {
        saveLanguage(lang);
        applyTranslations();
    }
}

// Toggle between languages
function toggleLanguage() {
    const newLang = currentLang === 'tr' ? 'en' : 'tr';
    switchLanguage(newLang);
}

// Initialize language system
async function initLanguage() {
    const lang = getSavedLanguage();
    await loadTranslations(lang);
    applyTranslations();
}

// Export for use in other scripts
window.i18n = {
    t,
    switchLanguage,
    toggleLanguage,
    getCurrentLang: () => currentLang
};

