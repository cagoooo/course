/**
 * 新版本更新通知（2026-11-27）
 *
 * 流程：vite-plugin-pwa（registerType: 'prompt'）偵測到新的 Service Worker 進入等待
 *   → 讀伺服器的 version.json（不經快取）和目前頁面的 BUILD_VERSION 比對
 *   → 真的比較新、而且這次瀏覽沒按過「稍後」才顯示通知卡
 *   → 老師按「立即更新」才啟用新版並重新整理（不會自動重整打斷使用）
 *
 * 長時間開著的分頁：回到前景時最多每 10 分鐘、平常每 30 分鐘向伺服器檢查一次。
 * 參考技能：sw-update-prompt-version-gate、pwa-cache-bust、vite-chunk-hash-pwa-self-heal
 */
import { registerSW } from 'virtual:pwa-register';
import { isNewerBuild, describeUpdate } from './versionGate';
import './updateNotifier.css';

const PAGE_VERSION = typeof __BUILD_VERSION__ !== 'undefined' ? __BUILD_VERSION__ : 'dev';
const VERSION_URL = `${import.meta.env.BASE_URL}version.json`;
const DISMISS_KEY = 'smes_update_dismissed';
const ACK_KEY = 'smes_update_requested';
const CHECK_EVERY_MS = 30 * 60 * 1000;
const FOREGROUND_MIN_GAP_MS = 10 * 60 * 1000;

let registration = null;
let shownVersion = null;
let lastCheck = 0;
let applyUpdate = null;

const ss = {
    get(k) { try { return sessionStorage.getItem(k); } catch { return null; } },
    set(k, v) { try { sessionStorage.setItem(k, v); } catch { /* 私密模式等無法寫入時忽略 */ } },
};

async function fetchServerVersion() {
    try {
        const res = await fetch(`${VERSION_URL}?t=${Date.now()}`, { cache: 'no-store' });
        if (!res.ok) return null;
        const data = await res.json();
        return typeof data.version === 'string' ? data.version : null;
    } catch {
        return null;
    }
}

async function maybeShow() {
    const serverVersion = await fetchServerVersion();
    // 查不到版本時仍提示（新的 SW 已經在等待，寧可多提醒一次）
    const target = serverVersion || 'unknown';
    if (serverVersion && !isNewerBuild(serverVersion, PAGE_VERSION)) return;
    if (ss.get(DISMISS_KEY) === target || ss.get(ACK_KEY) === target) return;
    if (shownVersion === target) return;
    shownVersion = target;
    renderCard(serverVersion);
}

function renderCard(serverVersion) {
    document.getElementById('smes-update-card')?.remove();
    const card = document.createElement('div');
    card.id = 'smes-update-card';
    card.className = 'smes-update-card';
    card.setAttribute('role', 'status');
    card.setAttribute('aria-live', 'polite');
    card.innerHTML = `
        <div class="smes-update-card__icon" aria-hidden="true">🔄</div>
        <div class="smes-update-card__body">
            <p class="smes-update-card__title">課表系統有新版本了！</p>
            <p class="smes-update-card__text">按「立即更新」就能看到最新的課表與功能</p>
            <p class="smes-update-card__ver"></p>
        </div>
        <div class="smes-update-card__actions">
            <button type="button" class="smes-update-card__btn smes-update-card__btn--primary" data-act="update">立即更新</button>
            <button type="button" class="smes-update-card__btn" data-act="later">稍後</button>
        </div>`;
    card.querySelector('.smes-update-card__ver').textContent = describeUpdate(serverVersion, PAGE_VERSION);
    card.addEventListener('click', (e) => {
        const act = e.target.closest('button')?.dataset.act;
        if (act === 'later') {
            ss.set(DISMISS_KEY, serverVersion || 'unknown');
            card.remove();
        } else if (act === 'update') {
            ss.set(ACK_KEY, serverVersion || 'unknown');
            const btn = e.target.closest('button');
            btn.disabled = true;
            btn.textContent = '更新中…';
            // 啟用等待中的新版，接手後自動重新整理；8 秒內沒接手就直接重新整理（不清快取、不註銷）
            if (applyUpdate) applyUpdate(true);
            setTimeout(() => window.location.reload(), 8000);
        }
    });
    document.body.appendChild(card);
}

async function checkForUpdate(force = false) {
    if (!registration || !navigator.onLine) return;
    const now = Date.now();
    if (!force && now - lastCheck < FOREGROUND_MIN_GAP_MS) return;
    lastCheck = now;
    try { await registration.update(); } catch { /* 離線或伺服器忙碌，下次再查 */ }
}

export function initUpdateNotifier() {
    if (!('serviceWorker' in navigator)) return;
    applyUpdate = registerSW({
        onNeedRefresh() { void maybeShow(); },
        onRegisteredSW(_url, reg) {
            registration = reg || null;
            if (!registration) return;
            lastCheck = Date.now();
            setInterval(() => checkForUpdate(true), CHECK_EVERY_MS);
            document.addEventListener('visibilitychange', () => {
                if (document.visibilityState === 'visible') void checkForUpdate();
            });
        },
    });

    // 開發測試：網址加 ?swdemo=1 直接叫出通知卡（不會真的更新）
    if (new URLSearchParams(window.location.search).has('swdemo')) {
        renderCard('9.9.9-demo000');
    }
}
