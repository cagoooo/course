import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import './index.css'
import './styles/desktop-ux.css'
import './styles/mobile-ux.css'

import { initUpdateNotifier } from './pwa/updateNotifier'

// 新版本通知：偵測到新版時跳出卡片，由使用者按「立即更新」才重新整理
initUpdateNotifier()

ReactDOM.createRoot(document.getElementById('root')).render(
    <React.StrictMode>
        <App />
    </React.StrictMode>,
)
