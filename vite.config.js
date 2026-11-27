import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

import { VitePWA } from 'vite-plugin-pwa'
import { readFileSync } from 'node:fs'
import { execSync } from 'node:child_process'

// 建置版本：<package.json 版本>-<提交短雜湊>，不含時間，同一個提交重新部署版本不變
// （新版本通知用它判斷是不是真的新版，見 src/pwa/versionGate.js）
const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf-8'))
const gitSha = (() => {
    if (process.env.GITHUB_SHA) return process.env.GITHUB_SHA
    try { return execSync('git rev-parse HEAD').toString().trim() } catch { return 'dev0000' }
})().slice(0, 7)
const BUILD_VERSION = `${pkg.version}-${gitSha}`

// 把版本寫進 index.html（og:image 防快取、build-version meta）並輸出 version.json
const buildVersionPlugin = () => ({
    name: 'smes-build-version',
    transformIndexHtml: html => html.replaceAll('__BUILD_VERSION__', BUILD_VERSION),
    generateBundle() {
        this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ version: BUILD_VERSION }) })
    }
})

// https://vitejs.dev/config/
export default defineConfig({
    base: '/course/',
    define: {
        __APP_VERSION__: JSON.stringify(pkg.version),
        __BUILD_VERSION__: JSON.stringify(BUILD_VERSION)
    },
    plugins: [
        react(),
        buildVersionPlugin(),
        VitePWA({
            // prompt：新版先在背景下載，跳出通知讓使用者按「立即更新」，不自動重新整理
            registerType: 'prompt',
            injectRegister: false,
            devOptions: {
                enabled: false // 開發模式不啟用 SW，避免快取干擾 HMR
            },
            includeAssets: ['favicon.ico', 'favicon.svg', 'apple-touch-icon.png'],
            workbox: {
                // 從舊的自動更新模式轉換時，第一次安裝直接接手一次（見 public/sw-transition.js）
                importScripts: ['sw-transition.js'],
                // 允許快取較大的 chunk (exceljs/firebase 拆分後仍可能 >2MB)
                maximumFileSizeToCacheInBytes: 3 * 1024 * 1024, // 3 MB
                // 只快取 http/https 請求，排除 chrome-extension:// 等非標準協定
                navigateFallback: '/course/index.html',
                navigateFallbackDenylist: [/^\/api/],
                runtimeCaching: [
                    {
                        // 只快取本站自己的檔案。不可攔截 Firestore／Google 登入等外部連線：
                        // 資料庫長連線會讓舊版 Service Worker 一直「有請求在處理」，新版卡在等待中無法換版
                        // version.json 一律向伺服器拿最新的，不能被快取（新版本通知靠它比對）
                        urlPattern: ({ url }) => url.origin === self.location.origin && !url.pathname.endsWith('/version.json'),
                        handler: 'StaleWhileRevalidate',
                        options: {
                            cacheName: 'smes-runtime-cache',
                            expiration: {
                                maxEntries: 200,
                                maxAgeSeconds: 60 * 60 * 24 * 7 // 7 天
                            }
                        }
                    }
                ]
            },
            manifest: {
                name: 'SMES 課表查詢系統',
                short_name: 'SMES 課表',
                description: '石門國小教師課表、班級課表、專科教室課表查詢',
                lang: 'zh-Hant-TW',
                start_url: './',
                scope: './',
                theme_color: '#6366f1',
                background_color: '#f8fafc',
                display: 'standalone',
                orientation: 'portrait',
                icons: [
                    { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
                    { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
                    { src: 'icons/icon-192-maskable.png', sizes: '192x192', type: 'image/png', purpose: 'maskable' },
                    { src: 'icons/icon-512-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }
                ]
            }
        })
    ],
    server: {
        port: 3000,
        open: true
    },
    build: {
        outDir: 'dist',
        sourcemap: true,
        rollupOptions: {
            output: {
                manualChunks: {
                    // 將大型套件拆分為獨立 chunk，避免主 bundle 超過 2MB
                    exceljs: ['exceljs'],
                    firebase: ['firebase/app', 'firebase/auth', 'firebase/firestore', 'firebase/storage']
                }
            }
        }
    }
})
