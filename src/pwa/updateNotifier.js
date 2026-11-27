/**
 * 新版本更新通知（2026-11-27）
 *
 * 流程：vite-plugin-pwa（registerType: 'prompt'）偵測到新的 Service Worker 進入等待
 *   → 讀伺服器的 version.json（不經快取）和目前頁面的 BUILD_VERSION 比對
 *   → 真的比較新、而且這次瀏覽沒按過「稍後」才顯示通知卡
 *   → 老師按「立即更新」才啟用新版並重新整理（不會自動重整打斷使用）
 *
 * 長時間開著的分頁：回到前景時最多每 10 分鐘、平常每 30 分鐘向伺服器檢查一次。
 * 換成新版後（按更新、或關掉分頁後自動換版、或從舊版轉換）新頁面會跳一次「已更新」提示，
 * 讓老師知道現在看到的是新版。每次發版請同步修改 WHATS_NEW。
 * 參考技能：sw-update-prompt-version-gate、pwa-cache-bust、vite-chunk-hash-pwa-self-heal
 */
import { registerSW } from 'virtual:pwa-register';
import { isNewerBuild, describeUpdate, formatBuildVersion } from './versionGate';
import './updateNotifier.css';

const PAGE_VERSION = typeof __BUILD_VERSION__ !== 'undefined' ? __BUILD_VERSION__ : 'dev';
const VERSION_URL = `${import.meta.env.BASE_URL}version.json`;
const DISMISS_KEY = 'smes_update_dismissed';
const ACK_KEY = 'smes_update_requested';
const CHECK_EVERY_MS = 30 * 60 * 1000;
const FOREGROUND_MIN_GAP_MS = 10 * 60 * 1000;
const LAST_SEEN_KEY = 'smes_last_seen_build';
// 這一版更新了什麼（「已更新」提示用；每次發版同步修改）
const WHATS_NEW = '教師課表也改成直接點名字：導師依年級排好、科任標出科目，點一下就看到課表和本週節數';

let registration = null;
let shownVersion = null;
let lastCheck = 0;
let applyUpdate = null;

const ls = {
    get(k) { try { return localStorage.getItem(k); } catch { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch { /* 無法寫入時忽略 */ } },
};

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

/** 這個頁面是不是剛換成新版：上次看到的版本不同，或從沒有記錄的舊版網頁轉換過來 */
function announceIfJustUpdated() {
    if (PAGE_VERSION === 'dev') return;
    const lastSeen = ls.get(LAST_SEEN_KEY);
    const hadController = !!(navigator.serviceWorker && navigator.serviceWorker.controller);
    ls.set(LAST_SEEN_KEY, PAGE_VERSION);
    const justUpdated = lastSeen ? lastSeen !== PAGE_VERSION : hadController;
    if (justUpdated) renderUpdatedToast();
}

function renderUpdatedToast() {
    const show = () => {
        document.getElementById('smes-updated-toast')?.remove();
        const t = document.createElement('div');
        t.id = 'smes-updated-toast';
        t.className = 'smes-updated-toast';
        t.setAttribute('role', 'status');
        t.innerHTML = `
            <span class="smes-updated-toast__icon" aria-hidden="true">✅</span>
            <div class="smes-updated-toast__body">
                <p class="smes-updated-toast__title"></p>
                <p class="smes-updated-toast__text"></p>
            </div>
            <button type="button" class="smes-updated-toast__close" aria-label="關閉">×</button>`;
        const v = formatBuildVersion(PAGE_VERSION).replace(/（.*）$/, '');
        t.querySelector('.smes-updated-toast__title').textContent = `課表系統已更新到 ${v}`;
        t.querySelector('.smes-updated-toast__text').textContent = WHATS_NEW;
        t.querySelector('button').addEventListener('click', () => t.remove());
        document.body.appendChild(t);
        setTimeout(() => t.remove(), 9000);
    };
    if (document.body) show(); else document.addEventListener('DOMContentLoaded', show, { once: true });
}

export function initUpdateNotifier() {
    if (!('serviceWorker' in navigator)) return;
    announceIfJustUpdated();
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

    // 開發測試：網址加 ?swdemo=1 叫出更新通知卡、?updateddemo=1 叫出「已更新」提示（不會真的更新）
    const params = new URLSearchParams(window.location.search);
    if (params.has('swdemo')) renderCard('9.9.9-demo000');
    if (params.has('updateddemo')) renderUpdatedToast();
}
