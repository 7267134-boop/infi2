/**
 * ==============================================================================
 * course-modals.js — מנוע ההדרכה והפצת הקורס
 * חשבון אינפיניטסימלי 2 (20475) • האוניברסיטה הפתוחה
 * ==============================================================================
 * 1. חלון מדריך ומפת האתר (מוצג אוטומטית בכניסה ראשונה אי-פעם לעמוד הראשי בלבד)
 * 2. חלון שיתוף ומאגר הקורסים (מוצג בעמוד הראשי בלבד החל מ-24 שעות לאחר כניסה ראשונה וכל 5 ימים)
 * מנוהל במלואו באמצעות localStorage ללא איסוף מידע וללא שרת.
 * ==============================================================================
 */

(function () {
    'use strict';

    if (window.__INFI2_MODALS_INITIALIZED__) return;
    window.__INFI2_MODALS_INITIALIZED__ = true;

    const COURSE_URL = 'https://infi2-9rg.pages.dev/';
    const PORTAL_URL = 'https://all-the-courses.pages.dev/';

    const STORAGE_KEYS = {
        FIRST_VISIT: 'infi2_modal_first_seen_ts',
        WELCOME_SHOWN: 'infi2_welcome_modal_shown',
        SHARE_LAST_SHOWN: 'infi2_last_share_popup_ts'
    };

    const ONE_DAY_MS = 24 * 60 * 60 * 1000;
    const FIVE_DAYS_MS = 5 * ONE_DAY_MS;

    let activeWelcomeEscHandler = null;
    let activeShareEscHandler = null;

    function isMainPage() {
        try {
            const pathname = (window.location.pathname || '').toLowerCase().replace(/\\/g, '/');
            if (pathname === '' || pathname === '/' || pathname.endsWith('/')) return true;
            const segments = pathname.split('/').filter(Boolean);
            if (segments.length === 0) return true;
            const lastSegment = segments[segments.length - 1];
            return lastSegment === 'index.html' || lastSegment === 'index.htm' || lastSegment === 'index';
        } catch (e) {
            return false;
        }
    }

    function isStorageAvailable() {
        try {
            const testKey = '__infi2_ls_test__';
            localStorage.setItem(testKey, '1');
            localStorage.removeItem(testKey);
            return true;
        } catch (e) {
            return false;
        }
    }

    function injectStyles() {
        if (document.getElementById('infi2-modals-styles')) return;

        const styleEl = document.createElement('style');
        styleEl.id = 'infi2-modals-styles';
        styleEl.textContent = `
            @keyframes infi2FadeInBackdrop {
                from { opacity: 0; }
                to { opacity: 1; }
            }
            @keyframes infi2ScaleInModal {
                from { opacity: 0; transform: scale(0.94) translateY(16px); }
                to { opacity: 1; transform: scale(1) translateY(0); }
            }
            @keyframes infi2ToastSlide {
                from { opacity: 0; transform: translate(-50%, -20px); }
                to { opacity: 1; transform: translate(-50%, 0); }
            }

            .infi2-backdrop {
                position: fixed;
                inset: 0;
                background: rgba(15, 23, 42, 0.72);
                backdrop-filter: blur(4px);
                -webkit-backdrop-filter: blur(4px);
                z-index: 99999;
                display: flex;
                align-items: center;
                justify-content: center;
                padding: 16px;
                opacity: 0;
                animation: infi2FadeInBackdrop 0.25s ease-out forwards;
                font-family: 'Heebo', 'Rubik', system-ui, -apple-system, sans-serif;
                direction: rtl;
                text-align: right;
                box-sizing: border-box;
                -webkit-font-smoothing: antialiased;
                -moz-osx-font-smoothing: grayscale;
            }
            .infi2-backdrop * {
                box-sizing: border-box;
            }

            .infi2-modal-card {
                position: relative;
                width: 100%;
                background: #ffffff;
                color: #0f172a;
                border: 1.5px solid #bfdbfe;
                border-radius: 22px;
                box-shadow: 0 24px 54px -12px rgba(15, 23, 42, 0.42), 0 0 28px rgba(37, 99, 235, 0.22);
                display: flex;
                flex-direction: column;
                max-height: 88vh;
                opacity: 0;
                animation: infi2ScaleInModal 0.28s cubic-bezier(0.16, 1, 0.3, 1) forwards;
                overflow: hidden;
            }
            .infi2-modal-card.welcome-size {
                max-width: 800px;
            }
            .infi2-modal-card.share-size {
                max-width: 560px;
            }

            .infi2-close-btn {
                position: absolute;
                top: 14px;
                left: 14px;
                width: 36px;
                height: 36px;
                border-radius: 50%;
                background: #f1f5f9;
                border: 1px solid #cbd5e1;
                color: #334155;
                font-size: 17px;
                font-weight: 700;
                line-height: 1;
                cursor: pointer;
                display: flex;
                align-items: center;
                justify-content: center;
                transition: all 0.2s ease;
                z-index: 10;
            }
            .infi2-close-btn:hover {
                background: #ef4444;
                color: #ffffff;
                border-color: #ef4444;
                transform: rotate(90deg);
            }

            .infi2-header {
                padding: 20px 26px 14px 56px;
                border-bottom: 1px solid #bfdbfe;
                background: linear-gradient(180deg, #eff6ff 0%, #ffffff 100%);
                position: relative;
                flex-shrink: 0;
            }
            .infi2-badge {
                display: inline-flex;
                align-items: center;
                gap: 6px;
                padding: 4px 12px;
                border-radius: 9999px;
                font-size: 12.5px;
                font-weight: 800;
                background: #eff6ff;
                color: #1d4ed8;
                border: 1px solid #bfdbfe;
                margin-bottom: 8px;
            }
            .infi2-title {
                margin: 0 0 4px 0;
                font-size: 20px;
                font-weight: 900;
                color: #1d4ed8;
                line-height: 1.3;
            }
            .infi2-subtitle {
                margin: 0;
                font-size: 13.5px;
                color: #475569;
                line-height: 1.45;
            }

            .infi2-body {
                padding: 18px 26px;
                overflow-y: auto;
                -webkit-overflow-scrolling: touch;
                flex-grow: 1;
            }

            .infi2-guide-card {
                background: linear-gradient(135deg, #eff6ff 0%, #ffffff 100%);
                border: 1px solid #bfdbfe;
                border-radius: 14px;
                padding: 14px 16px;
                margin-bottom: 16px;
            }
            .infi2-guide-title {
                font-size: 14.5px;
                font-weight: 800;
                color: #1d4ed8;
                margin-bottom: 4px;
                display: flex;
                align-items: center;
                gap: 8px;
            }
            .infi2-guide-text {
                font-size: 13.5px;
                color: #334155;
                line-height: 1.55;
                margin: 0;
            }

            .infi2-acc-container {
                display: flex;
                flex-direction: column;
                gap: 10px;
                margin-bottom: 10px;
            }
            .infi2-acc-item {
                border: 1.5px solid #e2e8f0;
                background: #ffffff;
                border-radius: 14px;
                transition: border-color 0.2s ease, box-shadow 0.2s ease, background-color 0.2s ease;
                overflow: hidden;
                flex-shrink: 0;
            }
            .infi2-acc-item:hover {
                border-color: #bfdbfe;
                background: #eff6ff;
                box-shadow: 0 4px 14px rgba(37, 99, 235, 0.16);
            }
            .infi2-acc-item.open {
                border-color: #2563eb;
                box-shadow: 0 4px 18px rgba(37, 99, 235, 0.18);
                background: #ffffff;
            }
            .infi2-acc-header {
                width: 100%;
                background: none;
                border: none;
                padding: 13px 16px;
                display: flex;
                align-items: center;
                justify-content: space-between;
                cursor: pointer;
                text-align: right;
                gap: 12px;
                font-family: inherit;
            }
            .infi2-acc-header-left {
                display: flex;
                align-items: center;
                gap: 12px;
                flex: 1;
                min-width: 0;
            }
            .infi2-acc-icon {
                font-size: 20px;
                width: 38px;
                height: 38px;
                border-radius: 10px;
                background: #eff6ff;
                border: 1px solid #bfdbfe;
                display: flex;
                align-items: center;
                justify-content: center;
                flex-shrink: 0;
            }
            .infi2-acc-header-text {
                flex: 1;
                min-width: 0;
            }
            .infi2-acc-name {
                font-size: 14.5px;
                font-weight: 800;
                color: #0f172a;
                line-height: 1.35;
                margin-bottom: 2px;
            }
            .infi2-acc-item.open .infi2-acc-name {
                color: #1d4ed8;
            }
            .infi2-acc-snippet {
                font-size: 12.5px;
                color: #64748b;
                line-height: 1.4;
                white-space: nowrap;
                overflow: hidden;
                text-overflow: ellipsis;
            }
            .infi2-acc-chevron {
                font-size: 12px;
                color: #94a3b8;
                width: 28px;
                height: 28px;
                border-radius: 50%;
                display: flex;
                align-items: center;
                justify-content: center;
                transition: transform 0.25s ease, color 0.2s ease, background 0.2s ease;
                flex-shrink: 0;
            }
            .infi2-acc-item.open .infi2-acc-chevron {
                transform: rotate(180deg);
                color: #2563eb;
                background: #eff6ff;
            }

            .infi2-acc-content {
                display: none;
                padding: 0 18px 16px 18px;
                animation: infi2FadeInBackdrop 0.2s ease-out forwards;
            }
            .infi2-acc-item.open .infi2-acc-content {
                display: block;
            }
            .infi2-acc-desc {
                font-size: 13.5px;
                color: #0f172a;
                line-height: 1.65;
                padding-top: 12px;
                border-top: 1px dashed #bfdbfe;
            }
            .infi2-acc-desc code {
                background: #f1f5f9;
                padding: 1px 5px;
                border-radius: 5px;
                font-size: 12px;
                color: #0f172a;
                direction: ltr;
                unicode-bidi: isolate;
            }
            .infi2-acc-tags {
                display: flex;
                flex-wrap: wrap;
                gap: 6px;
                margin: 12px 0 8px 0;
            }
            .infi2-tag {
                font-size: 11.5px;
                font-weight: 700;
                background: #eff6ff;
                color: #1d4ed8;
                border: 1px solid #bfdbfe;
                padding: 2px 10px;
                border-radius: 9999px;
            }
            .infi2-acc-action-btn {
                display: inline-flex;
                align-items: center;
                gap: 6px;
                font-size: 12.5px;
                font-weight: 800;
                color: #ffffff;
                background: #2563eb;
                padding: 7px 14px;
                border-radius: 9px;
                text-decoration: none;
                margin-top: 6px;
                transition: background 0.15s ease, transform 0.15s ease;
            }
            .infi2-acc-action-btn:hover {
                background: #1d4ed8;
                transform: translateX(-2px);
            }

            .infi2-footer {
                padding: 14px 26px;
                border-top: 1px solid #e2e8f0;
                background: #f8fafc;
                display: flex;
                align-items: center;
                justify-content: space-between;
                gap: 12px;
                flex-wrap: wrap;
                flex-shrink: 0;
            }
            .infi2-footer-notice {
                font-size: 12.5px;
                color: #475569;
                font-weight: 600;
                line-height: 1.45;
                flex: 1;
                min-width: 200px;
            }
            .infi2-btn-row {
                display: flex;
                gap: 8px;
                align-items: center;
            }
            .infi2-btn-primary {
                background: #2563eb;
                color: #ffffff;
                border: none;
                padding: 8px 18px;
                border-radius: 10px;
                font-size: 13.5px;
                font-weight: 800;
                cursor: pointer;
                display: inline-flex;
                align-items: center;
                justify-content: center;
                gap: 6px;
                text-decoration: none;
                transition: background 0.15s ease, transform 0.15s ease;
            }
            .infi2-btn-primary:hover {
                background: #1d4ed8;
                transform: translateY(-1px);
            }
            .infi2-btn-secondary {
                background: #ffffff;
                border: 1.5px solid #cbd5e1;
                color: #334155;
                padding: 8px 14px;
                border-radius: 10px;
                font-size: 13px;
                font-weight: 700;
                cursor: pointer;
                display: inline-flex;
                align-items: center;
                justify-content: center;
                gap: 6px;
                text-decoration: none;
                transition: all 0.15s ease;
            }
            .infi2-btn-secondary:hover {
                background: #f1f5f9;
                border-color: #94a3b8;
            }
            .infi2-btn-success {
                background: #10b981 !important;
                border-color: #10b981 !important;
                color: #ffffff !important;
            }

            .infi2-share-box {
                background: #eff6ff;
                border: 1.5px solid #bfdbfe;
                border-radius: 14px;
                padding: 14px 16px;
                margin-bottom: 14px;
            }
            .infi2-share-text {
                margin: 0;
                font-size: 13.5px;
                color: #1e293b;
                line-height: 1.6;
                font-weight: 600;
            }
            .infi2-share-hub-card {
                display: flex;
                align-items: center;
                justify-content: space-between;
                gap: 14px;
                padding: 14px 16px;
                background: linear-gradient(135deg, #f0fdf4 0%, #dcfce7 100%);
                border: 1.5px solid #bbf7d0;
                border-radius: 14px;
                flex-wrap: wrap;
            }
            .infi2-hub-btn {
                padding: 8px 16px;
                background: #16a34a;
                color: #ffffff;
                text-decoration: none;
                border-radius: 10px;
                font-weight: 800;
                font-size: 13px;
                display: inline-flex;
                align-items: center;
                gap: 6px;
                box-shadow: 0 4px 12px rgba(22, 163, 74, 0.25);
                white-space: nowrap;
                transition: background 0.15s ease, transform 0.15s ease;
            }
            .infi2-hub-btn:hover {
                background: #15803d;
                transform: translateY(-1px);
            }

            .infi2-toast {
                position: fixed;
                top: 24px;
                left: 50%;
                transform: translateX(-50%);
                background: #0f172a;
                color: #ffffff;
                padding: 11px 22px;
                border-radius: 9999px;
                font-size: 13.5px;
                font-weight: 700;
                display: flex;
                align-items: center;
                gap: 8px;
                box-shadow: 0 10px 30px rgba(0, 0, 0, 0.35);
                border: 1px solid #2563eb;
                z-index: 100000;
                animation: infi2ToastSlide 0.3s cubic-bezier(0.16, 1, 0.3, 1);
            }

            @media (max-width: 640px) {
                .infi2-header {
                    padding: 18px 18px 12px 52px;
                }
                .infi2-title {
                    font-size: 17.5px;
                }
                .infi2-body {
                    padding: 14px 16px;
                }
                .infi2-footer {
                    padding: 12px 16px 16px 16px;
                }
                .infi2-btn-row {
                    flex-direction: column;
                    width: 100%;
                }
                .infi2-btn-primary, .infi2-btn-secondary {
                    width: 100%;
                }
            }
        `;
        document.head.appendChild(styleEl);
    }

    function showToast(message, emoji) {
        const existing = document.querySelector('.infi2-toast');
        if (existing) existing.remove();

        const toast = document.createElement('div');
        toast.className = 'infi2-toast no-invert';
        toast.innerHTML = `<span>${emoji || '✅'}</span><span>${message}</span>`;
        document.body.appendChild(toast);

        setTimeout(() => {
            toast.style.opacity = '0';
            toast.style.transition = 'opacity 0.25s ease';
            setTimeout(() => toast.remove(), 260);
        }, 3000);
    }

    function copyCourseLink(btnElement) {
        const handleSuccess = () => {
            showToast('הקישור הועתק ללוח: ' + COURSE_URL, '📋');
            if (btnElement) {
                const origHtml = btnElement.innerHTML;
                btnElement.classList.add('infi2-btn-success');
                btnElement.innerHTML = '<span>✓</span><span>הקישור הועתק!</span>';
                setTimeout(() => {
                    btnElement.classList.remove('infi2-btn-success');
                    btnElement.innerHTML = origHtml;
                }, 2200);
            }
        };

        if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(COURSE_URL).then(handleSuccess).catch(() => {
                fallbackCopy(COURSE_URL, handleSuccess);
            });
        } else {
            fallbackCopy(COURSE_URL, handleSuccess);
        }
    }

    function fallbackCopy(text, callback) {
        const textArea = document.createElement('textarea');
        textArea.value = text;
        textArea.style.position = 'fixed';
        textArea.style.top = '-9999px';
        textArea.style.left = '-9999px';
        document.body.appendChild(textArea);
        textArea.focus();
        textArea.select();
        try {
            document.execCommand('copy');
            if (callback) callback();
        } catch (e) {
            showToast('הקישור הישיר: ' + text, '🔗');
        }
        document.body.removeChild(textArea);
    }

    function removeWelcomeModal() {
        if (activeWelcomeEscHandler) {
            document.removeEventListener('keydown', activeWelcomeEscHandler);
            activeWelcomeEscHandler = null;
        }
        const existing = document.getElementById('infi2-welcome-backdrop');
        if (existing) existing.remove();
    }

    function removeShareModal() {
        if (activeShareEscHandler) {
            document.removeEventListener('keydown', activeShareEscHandler);
            activeShareEscHandler = null;
        }
        const existing = document.getElementById('infi2-share-backdrop');
        if (existing) existing.remove();
    }

    function createWelcomeModal() {
        try { localStorage.setItem(STORAGE_KEYS.WELCOME_SHOWN, 'true'); } catch (e) {}

        injectStyles();
        removeWelcomeModal();

        const backdrop = document.createElement('div');
        backdrop.id = 'infi2-welcome-backdrop';
        backdrop.className = 'infi2-backdrop no-invert';

        backdrop.innerHTML = `
            <div class="infi2-modal-card welcome-size" role="dialog" aria-modal="true" aria-labelledby="infi2-welcome-title">
                <button type="button" class="infi2-close-btn" id="infi2-welcome-close-x" aria-label="סגור חלון">✕</button>

                <div class="infi2-header">
                    <div class="infi2-badge">
                        <span>∫</span>
                        <span>מדריך התמצאות ולמידה בקורס</span>
                    </div>
                    <h2 class="infi2-title" id="infi2-welcome-title">חשבון אינפיניטסימלי 2 (20475)</h2>
                    <p class="infi2-subtitle">מפת האתר העדכנית: פרקי הלימוד, סימולציות אינטראקטיביות, תרגול ומאגרי בחינות</p>
                </div>

                <div class="infi2-body">
                    <div class="infi2-guide-card">
                        <div class="infi2-guide-title">
                            <span>🧭</span>
                            <span>ברוכים הבאים! איך מפיקים את המקסימום מהאתר:</span>
                        </div>
                        <p class="infi2-guide-text">
                            כל אחד מ-5 הכלים והמרכזים מטה סגור ומסודר לנוחיותכם. לחצו על כל סעיף כדי לפתוח פירוט מלא ולקפוץ ישר לחלק הרלוונטי באתר:
                        </p>
                    </div>

                    <div class="infi2-acc-container">
                        <!-- פריט 1 (סגור בהתחלה) -->
                        <div class="infi2-acc-item" id="infi2-acc-1">
                            <button type="button" class="infi2-acc-header" onclick="window.__infi2ToggleAcc(1)">
                                <div class="infi2-acc-header-left">
                                    <div class="infi2-acc-icon">📚</div>
                                    <div class="infi2-acc-header-text">
                                        <div class="infi2-acc-name">1. פרקי הלימוד (7 יחידות) ו-3 מצבי התצוגה</div>
                                        <div class="infi2-acc-snippet">כיסוי מלא של 7 היחידות (מאינטגרל מסוים ועד שני משתנים) ב-3 מצבי תצוגה</div>
                                    </div>
                                </div>
                                <div class="infi2-acc-chevron">▼</div>
                            </button>
                            <div class="infi2-acc-content">
                                <div class="infi2-acc-desc">
                                    כיסוי מתודי מלא של <strong>7 יחידות הלימוד</strong>: (1) האינטגרל המסוים (דארבו, רימן והמשפט היסודי), (2) שיטות אינטגרציה, (3) האינטגרל המוכלל, (4) פיתוחי טיילור ומקלורן, (5) טורים אינסופיים, (6) סדרות וטורים של פונקציות (התכנסות במ"ש וטורי חזקות), ו-(7) חשבון דיפרנציאלי של פונקציות בשני משתנים.
                <div style="background: #eff6ff; border: 1.5px solid #bfdbfe; border-radius: 12px; padding: 10px 14px; margin-top: 8px;">
                    <strong style="color: #1d4ed8; font-size: 13px; display: block; margin-bottom: 4px;">🎚️ 3 מצבי התצוגה בראש כל יחידה:</strong>
                    <span style="font-size: 12.5px; color: #1e293b;"><strong>🏛️ מצב פורמלי</strong> (הגדרות והוכחות מלאות) • <strong>📖 בגובה העיניים</strong> (הסברים אינטואיטיביים ואנלוגיות) • <strong>⚡ משפטים נטו</strong> (ריכוז משפטים ותנאים לחזרה מהירה).</span>
                </div>
                                </div>
                                <div class="infi2-acc-tags">
                                    <span class="infi2-tag">7 יחידות מלאות</span>
                                    <span class="infi2-tag">3 מצבי תצוגה</span>
                                    <span class="infi2-tag">שאלות הכוונה ❓</span>
                                </div>
                                <a href="2_20475_1.html" class="infi2-acc-action-btn">
                                    <span>כניסה ליחידה 1: האינטגרל המסוים</span>
                                    <span>←</span>
                                </a>
                            </div>
                        </div>

                        <!-- פריט 2 (סגור בהתחלה) -->
                        <div class="infi2-acc-item" id="infi2-acc-2">
                            <button type="button" class="infi2-acc-header" onclick="window.__infi2ToggleAcc(2)">
                                <div class="infi2-acc-header-left">
                                    <div class="infi2-acc-icon">🌊</div>
                                    <div class="infi2-acc-header-text">
                                        <div class="infi2-acc-name">2. סימולציות ומעבדות גרפיות — מה לומדים מהן</div>
                                        <div class="infi2-acc-snippet">סכומי דרבו ורימן, קירובי טיילור, התכנסות במ"ש, משטחים z = f(x, y) וגרדיאנט</div>
                                    </div>
                                </div>
                                <div class="infi2-acc-chevron">▼</div>
                            </button>
                            <div class="infi2-acc-content">
                                <div class="infi2-acc-desc">
                                    המחשות ויזואליות אינטראקטיביות המשולבות ביחידות ובמעבדה:
                <ul style="margin: 6px 0; padding-right: 18px; line-height: 1.6; font-size: 12.5px; color: #1e293b;">
                    <li><strong>🎯 מה מומחש בקורס:</strong> חלוקות של קטע וסכומי דרבו ורימן, קירובי טיילור מסדרים עולים, התכנסות נקודתית מול התכנסות במידה שווה של טורי פונקציות, משטחים רב-משתניים z = f(x, y), מישורי משיק ווקטור הגרדיאנט.</li>
                    <li><strong>💡 איך לעבוד נכון:</strong> שחקו בסליידרים, שנו סדר פולינום ומקרי קצה — ותרגלו גם ב-14 הסימולציות שב-<a href="game.html" style="color: #2563eb; font-weight: 700; text-decoration: underline;">אליפות אינפי 2 (game.html)</a>.</li>
                </ul>
                                </div>
                                <div class="infi2-acc-tags">
                                    <span class="infi2-tag">דרבו ורימן</span>
                                    <span class="infi2-tag">טיילור והתכנסות במ"ש</span>
                                    <span class="infi2-tag">14 סימולציות במעבדה</span>
                                </div>
                                <a href="2_20475_1.html" class="infi2-acc-action-btn">
                                    <span>למעבדות ביחידה הראשונה</span>
                                    <span>←</span>
                                </a>
                            </div>
                        </div>

                        <!-- פריט 3 (סגור בהתחלה) -->
                        <div class="infi2-acc-item" id="infi2-acc-3">
                            <button type="button" class="infi2-acc-header" onclick="window.__infi2ToggleAcc(3)">
                                <div class="infi2-acc-header-left">
                                    <div class="infi2-acc-icon">🎯</div>
                                    <div class="infi2-acc-header-text">
                                        <div class="infi2-acc-name">3. תרגול שאלות, Active Recall ומצבי הפתרון</div>
                                        <div class="infi2-acc-snippet">שאלות הכוונה ❓, דרגות פתרון מדורגות (רמז/שלד/מלא), אמריקאיות וניתוח מסיחים</div>
                                    </div>
                                </div>
                                <div class="infi2-acc-chevron">▼</div>
                            </button>
                            <div class="infi2-acc-content">
                                <div class="infi2-acc-desc">
                                    המערכת בנויה ללמידה אקטיבית ומדידה:
                <ul style="margin: 6px 0; padding-right: 18px; line-height: 1.6; font-size: 12.5px; color: #1e293b;">
                    <li><strong>❓ שאלות הכוונה (Active Recall):</strong> כפתור ❓ לצד תתי-סעיפים לבחינה עצמית לפני קריאת הפתרון.</li>
                    <li><strong>🎚️ פתרון ב-3 שכבות:</strong> רמז (כיוון מחשבה), שלד פתרון (שלבים עיקריים), ופתרון מלא ומנומק ברמת בחינה.</li>
                    <li><strong>🧠 אמריקאיות וניתוח מסיחים:</strong> הסבר מדוע מסיחים נפוצים שגויים ואיזה תנאי משפט חסר גרם לטעות.</li>
                </ul>
                                </div>
                                <div class="infi2-acc-tags">
                                    <span class="infi2-tag">שאלות הכוונה ❓</span>
                                    <span class="infi2-tag">רמז / שלד / פתרון מלא</span>
                                    <span class="infi2-tag">ניתוח מסיחים</span>
                                </div>
                                <a href="2_20475_1.html" class="infi2-acc-action-btn">
                                    <span>לתרגול ביחידות</span>
                                    <span>←</span>
                                </a>
                            </div>
                        </div>

                        <!-- פריט 4 (סגור בהתחלה) -->
                        <div class="infi2-acc-item" id="infi2-acc-4">
                            <button type="button" class="infi2-acc-header" onclick="window.__infi2ToggleAcc(4)">
                                <div class="infi2-acc-header-left">
                                    <div class="infi2-acc-icon">📑</div>
                                    <div class="infi2-acc-header-text">
                                        <div class="infi2-acc-name">4. מאגר 97 המועדים, טבלת המחזורים ו-Google Drive</div>
                                        <div class="infi2-acc-snippet">97 מועדים (2008–2025ג), מאגר מחזורים מלא, אלגוריתמים, דוגמאות נגדיות ודרייב</div>
                                    </div>
                                </div>
                                <div class="infi2-acc-chevron">▼</div>
                            </button>
                            <div class="infi2-acc-content">
                                <div class="infi2-acc-desc">
                                    פורטל בחינות מקיף להכנה לבחינה באינפי 2:
                <ul style="margin: 6px 0; padding-right: 18px; line-height: 1.6; font-size: 12.5px; color: #1e293b;">
                    <li><strong>📝 מאגר 97 מועדים רשמיים (2008–2025ג):</strong> טבלת מחזורים שלמה וכרטיסיות מחזורים פתורות, אלגוריתמי פתרון, טענות הוכח/הפרך ומאגר דוגמאות נגדיות קלאסיות.</li>
                    <li><strong>📁 קישורי Google Drive ומצב מיקוד:</strong> טפסי בחינה מקוריים, פתרונות רשמיים ומחברות בחינה מצטיינות (97–100) לצד תרגול במצב מיקוד נקי.</li>
                </ul>
                                </div>
                                <div class="infi2-acc-tags">
                                    <span class="infi2-tag">97 מועדים (2008–2025ג)</span>
                                    <span class="infi2-tag">מאגר מחזורים</span>
                                    <span class="infi2-tag">מחברות 97–100 בדרייב</span>
                                </div>
                                <a href="exams.html" class="infi2-acc-action-btn">
                                    <span>לפורטל 97 המועדים והדרייב</span>
                                    <span>←</span>
                                </a>
                            </div>
                        </div>

                        <!-- פריט 5 (סגור בהתחלה) -->
                        <div class="infi2-acc-item" id="infi2-acc-5">
                            <button type="button" class="infi2-acc-header" onclick="window.__infi2ToggleAcc(5)">
                                <div class="infi2-acc-header-left">
                                    <div class="infi2-acc-icon">📝</div>
                                    <div class="infi2-acc-header-text">
                                        <div class="infi2-acc-name">5. סיכום מקיף, אליפות אינפי 2 ועוזר AI</div>
                                        <div class="infi2-acc-snippet">מחברת סיכום דיגיטלית ליחידות 1–7, משחק האליפות (14 סימולציות) ועוזר AI מובנה</div>
                                    </div>
                                </div>
                                <div class="infi2-acc-chevron">▼</div>
                            </button>
                            <div class="infi2-acc-content">
                                <div class="infi2-acc-desc">
                                    המעטפת המסכמת להשלמת השליטה בקורס:
                <ul style="margin: 6px 0; padding-right: 18px; line-height: 1.6; font-size: 12.5px; color: #1e293b;">
                    <li><strong>📝 סיכום הקורס המקיף (<a href="summary.html" style="color: #2563eb; font-weight: 700; text-decoration: underline;">summary.html</a>):</strong> מחברת דיגיטלית עם מרקרים וטבלאות השוואה לכל 7 יחידות הקורס.</li>
                    <li><strong>🎮 אליפות אינפי 2 (<a href="game.html" style="color: #2563eb; font-weight: 700; text-decoration: underline;">game.html</a>):</strong> מסע למידה אינטראקטיבי עם XP, ספריית יחידות (0–7), 14 סימולציות גרפיות ומרתון 97 מבחנים.</li>
                    <li><strong>🤖 עוזר AI מובנה:</strong> זמין בכל דף באתר לשאלות, בירורים וחיזוק הבנה.</li>
                </ul>
                                </div>
                                <div class="infi2-acc-tags">
                                    <span class="infi2-tag">מחברת סיכום</span>
                                    <span class="infi2-tag">אליפות אינפי 2</span>
                                    <span class="infi2-tag">עוזר AI מובנה</span>
                                </div>
                                <a href="summary.html" class="infi2-acc-action-btn">
                                    <span>לסיכום הקורס המקיף</span>
                                    <span>←</span>
                                </a>
                            </div>
                        </div>
                    </div>
                </div>

                <div class="infi2-footer">
                    <div class="infi2-footer-notice">
                        💬 מכירים חברים שלומדים את הקורס? נשמח שתשתפו אותם בקישור הישיר לאתר.
                    </div>
                    <div class="infi2-btn-row">
                        <button type="button" class="infi2-btn-secondary" id="infi2-welcome-copy-btn">
                            📋 העתקת קישור לאתר
                        </button>
                        <button type="button" class="infi2-btn-primary" id="infi2-welcome-start-btn">
                            🚀 הבנתי, בואו נתחיל
                        </button>
                    </div>
                </div>
            </div>
        `;

        document.body.appendChild(backdrop);

        const closeBtnX = document.getElementById('infi2-welcome-close-x');
        const startBtn = document.getElementById('infi2-welcome-start-btn');
        const copyBtn = document.getElementById('infi2-welcome-copy-btn');

        if (closeBtnX) closeBtnX.addEventListener('click', window.closeCourseWelcomeModal);
        if (startBtn) startBtn.addEventListener('click', window.closeCourseWelcomeModal);
        if (copyBtn) {
            copyBtn.addEventListener('click', function () {
                copyCourseLink(this);
            });
        }

        backdrop.addEventListener('click', (e) => {
            if (e.target === backdrop) window.closeCourseWelcomeModal();
        });

        activeWelcomeEscHandler = (e) => {
            if (e.key === 'Escape') window.closeCourseWelcomeModal();
        };
        document.addEventListener('keydown', activeWelcomeEscHandler);
    }

    function createShareModal() {
        injectStyles();
        removeShareModal();

        const backdrop = document.createElement('div');
        backdrop.id = 'infi2-share-backdrop';
        backdrop.className = 'infi2-backdrop no-invert';

        backdrop.innerHTML = `
            <div class="infi2-modal-card share-size" role="dialog" aria-modal="true" aria-labelledby="infi2-share-title">
                <button type="button" class="infi2-close-btn" id="infi2-share-close-x" aria-label="סגור חלון">✕</button>

                <div class="infi2-header">
                    <div class="infi2-badge">
                        <span>💙</span>
                        <span>לומדים ונהנים? עוזרים גם לחברים!</span>
                    </div>
                    <h2 class="infi2-title" id="infi2-share-title">נהנים מהלימוד באינפי 2? שתפו והמליצו! 😊</h2>
                    <p class="infi2-subtitle">שיתוף קורס חשבון אינפיניטסימלי 2 ומאגר הקורסים החינמי</p>
                </div>

                <div class="infi2-body">
                    <div class="infi2-share-box">
                        <p class="infi2-share-text">מאגר הקורסים והסיכומים שלנו מתעדכן באופן שוטף לרווחת הסטודנטים. אם האתר עוזר לכם להבין אינטגרלים מוכללים, טורי פונקציות ודיפרנציאביליות בשני משתנים — נשמח שתשתפו את הקישור הישיר עם חברים!</p>
                    </div>

                    <div style="background: #ffffff; border: 1.5px solid #cbd5e1; border-radius: 14px; padding: 12px 14px; margin-bottom: 14px;">
                        <label for="infi2-share-link-input" style="display: block; font-size: 13px; font-weight: 800; color: #0f172a; margin-bottom: 8px;">
                            📋 קישור ישיר לאתר (נטו קישור):
                        </label>
                        <div style="display: flex; gap: 8px; align-items: center;">
                            <input id="infi2-share-link-input" type="text" readonly value="https://infi2-9rg.pages.dev/"
                                style="flex: 1; padding: 9px 12px; border: 1.5px solid #94a3b8; border-radius: 8px; font-size: 12.5px; background: #f8fafc; color: #0f172a; direction: ltr; text-align: left; font-family: monospace; font-weight: 600; outline: none;">
                            <button type="button" class="infi2-btn-primary" id="infi2-share-copy-btn" style="padding: 9px 15px; font-size: 13px; white-space: nowrap;">
                                <span>📋</span>
                                <span>העתק קישור</span>
                            </button>
                        </div>
                    </div>

                    <div class="infi2-share-hub-card">
                        <div style="flex: 1; min-width: 210px;">
                            <h4 style="margin: 0; font-size: 14px; font-weight: 800; color: #166534;">
                                🌐 מחפשים קורסים נוספים במדעי המחשב ומתמטיקה?
                            </h4>
                            <p style="margin: 4px 0 0 0; font-size: 12.5px; color: #15803d; line-height: 1.45;">
                                כל 11 הקורסים בפורטל הראשי: מתמטיקה (אינפי 1–2, ליניארית 1–2), שפות תכנות, OOP, מודלים חישוביים, בינה מלאכותית, מערכות הפעלה, רשתות וסייבר!
                            </p>
                        </div>
                        <a href="https://all-the-courses.pages.dev/" target="_blank" rel="noopener noreferrer" class="infi2-hub-btn">
                            <span>למאגר הקורסים הראשי</span>
                            <span>←</span>
                        </a>
                    </div>
                </div>

                <div class="infi2-footer">
                    <div class="infi2-footer-notice">
                        הכל פתוח וחינמי לחלוטין לטובת כל הסטודנטים באוניברסיטה הפתוחה.
                    </div>
                    <div class="infi2-btn-row">
                        <button type="button" class="infi2-btn-secondary" id="infi2-share-dismiss-btn">
                            סגור חלון
                        </button>
                    </div>
                </div>
            </div>
        `;

        document.body.appendChild(backdrop);

        const closeBtnX = document.getElementById('infi2-share-close-x');
        const dismissBtn = document.getElementById('infi2-share-dismiss-btn');
        const copyBtn = document.getElementById('infi2-share-copy-btn');

        if (closeBtnX) closeBtnX.addEventListener('click', window.closeCourseShareModal);
        if (dismissBtn) dismissBtn.addEventListener('click', window.closeCourseShareModal);
        if (copyBtn) {
            copyBtn.addEventListener('click', function () {
                const input = document.getElementById('infi2-share-link-input');
                if (input) {
                    input.select();
                    if (input.setSelectionRange) input.setSelectionRange(0, 99999);
                }
                copyCourseLink(this);
            });
        }

        backdrop.addEventListener('click', (e) => {
            if (e.target === backdrop) window.closeCourseShareModal();
        });

        activeShareEscHandler = (e) => {
            if (e.key === 'Escape') window.closeCourseShareModal();
        };
        document.addEventListener('keydown', activeShareEscHandler);
    }

    window.__infi2ToggleAcc = function (index) {
        const item = document.getElementById(`infi2-acc-${index}`);
        if (!item) return;
        const isOpen = item.classList.contains('open');

        document.querySelectorAll('.infi2-acc-item').forEach(el => {
            if (el !== item) el.classList.remove('open');
        });

        if (isOpen) {
            item.classList.remove('open');
        } else {
            item.classList.add('open');
        }
    };

    window.showCourseWelcomeModal = function () {
        createWelcomeModal();
    };

    window.closeCourseWelcomeModal = function () {
        try { localStorage.setItem(STORAGE_KEYS.WELCOME_SHOWN, 'true'); } catch (e) {}
        if (activeWelcomeEscHandler) {
            document.removeEventListener('keydown', activeWelcomeEscHandler);
            activeWelcomeEscHandler = null;
        }
        const backdrop = document.getElementById('infi2-welcome-backdrop');
        if (!backdrop) return;
        backdrop.style.opacity = '0';
        backdrop.style.transition = 'opacity 0.22s ease';
        setTimeout(() => {
            if (backdrop.parentNode) backdrop.remove();
        }, 220);
    };

    window.showCourseShareModal = function () {
        createShareModal();
    };

    window.closeCourseShareModal = function () {
        try { localStorage.setItem(STORAGE_KEYS.SHARE_LAST_SHOWN, Date.now().toString()); } catch (e) {}
        if (activeShareEscHandler) {
            document.removeEventListener('keydown', activeShareEscHandler);
            activeShareEscHandler = null;
        }
        const backdrop = document.getElementById('infi2-share-backdrop');
        if (!backdrop) return;
        backdrop.style.opacity = '0';
        backdrop.style.transition = 'opacity 0.22s ease';
        setTimeout(() => {
            if (backdrop.parentNode) backdrop.remove();
        }, 220);
    };


    function evaluateTriggers() {
        try {
            if (!isMainPage()) return;
            if (!isStorageAvailable()) return;

            const now = Date.now();
            let firstVisitTs = parseInt(localStorage.getItem(STORAGE_KEYS.FIRST_VISIT) || '0', 10);
            if (!firstVisitTs || isNaN(firstVisitTs)) {
                firstVisitTs = now;
                localStorage.setItem(STORAGE_KEYS.FIRST_VISIT, firstVisitTs.toString());
            }

            const welcomeShown = localStorage.getItem(STORAGE_KEYS.WELCOME_SHOWN) === 'true';

            // תרחיש 1: כניסה ראשונה אי-פעם לעמוד הראשי של האתר בלבד
            if (!welcomeShown) {
                localStorage.setItem(STORAGE_KEYS.WELCOME_SHOWN, 'true');
                setTimeout(() => {
                    createWelcomeModal();
                }, 800);
                return;
            }

            // תרחיש 2: משתמש חוזר (לאחר 24 שעות ומחזורי כל 5 ימים) - בעמוד הראשי בלבד
            const timeSinceFirstVisit = now - firstVisitTs;
            const lastShareTs = parseInt(localStorage.getItem(STORAGE_KEYS.SHARE_LAST_SHOWN) || '0', 10);

            if (timeSinceFirstVisit >= ONE_DAY_MS) {
                const timeSinceLastShare = now - lastShareTs;
                if (!lastShareTs || isNaN(lastShareTs) || timeSinceLastShare >= FIVE_DAYS_MS) {
                    localStorage.setItem(STORAGE_KEYS.SHARE_LAST_SHOWN, now.toString());
                    setTimeout(() => {
                        createShareModal();
                    }, 1200);
                }
            }
        } catch (e) {
            console.error('[infi2Modals] Error evaluating triggers:', e);
        }
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', evaluateTriggers);
    } else {
        evaluateTriggers();
    }
})();
