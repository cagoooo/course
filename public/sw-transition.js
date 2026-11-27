/*
 * 舊版 → 新版（更新通知模式）的一次性轉換（2026-11-27 v2.14.1）
 *
 * v2.13 以前的網頁用「自動更新」模式：新的 Service Worker 要自己搶先接手，網頁才會重新整理。
 * v2.14.0 改成「跳通知讓使用者按」後，新 SW 會乖乖等待，但舊網頁不會跳通知，
 * 結果老師一直停在舊版（例如專科教室課表一片空白）。
 *
 * 做法：第一次安裝「通知模式」的 SW 時直接接手一次（舊網頁收到後會自動重新整理成新版），
 * 並留下標記；之後的新版就照常等待，由網頁跳通知讓使用者按「立即更新」。
 * 標記名稱要帶本站名稱：cagoooo.github.io 底下各工具共用同一個快取空間。
 */
const SMES_PROMPT_MODE_MARK = 'smes-course-sw-prompt-mode-v1';

self.addEventListener('install', (event) => {
    event.waitUntil((async () => {
        const alreadyPromptMode = await caches.has(SMES_PROMPT_MODE_MARK);
        if (!alreadyPromptMode) {
            await caches.open(SMES_PROMPT_MODE_MARK);
            await self.skipWaiting();
        }
    })());
});
