/**
 * 版本比對閘門：決定「伺服器上的版本」是否真的比「目前頁面」新
 *
 * 版本格式：<semver>-<git 短雜湊>，例如 2.14.0-abc1234（建置時由 vite.config.js 產生，不含時間，
 * 同一個提交重新部署版本不變）。
 * - 完全相同 → 不是新版
 * - semver 較新 → 新版；semver 較舊 → CDN 殘留的舊檔，忽略
 * - 同 semver 不同雜湊 → 新版（沒升版號的修正也要推得出去）
 * - 任一邊解析不了 → 只要字串不同就視為新版（寧可多提醒，不擋真更新）
 */
export function parseBuildVersion(v) {
    const m = String(v || '').match(/^v?(\d+)\.(\d+)\.(\d+)-([0-9a-z]+)$/i);
    if (!m) return null;
    return { semver: [Number(m[1]), Number(m[2]), Number(m[3])], hash: m[4].toLowerCase() };
}

export function isNewerBuild(candidate, current) {
    if (!candidate || !current || candidate === current) return false;
    const c = parseBuildVersion(candidate);
    const p = parseBuildVersion(current);
    if (!c || !p) return true;
    for (let i = 0; i < 3; i++) {
        if (c.semver[i] > p.semver[i]) return true;
        if (c.semver[i] < p.semver[i]) return false;
    }
    return c.hash !== p.hash;
}

/** 通知卡的版本說明：版號不同只顯示版號，版號相同才補提交代碼 */
export function describeUpdate(serverVersion, pageVersion) {
    const s = parseBuildVersion(serverVersion);
    const p = parseBuildVersion(pageVersion);
    if (!s) return '';
    const sameSemver = p && s.semver.join('.') === p.semver.join('.');
    const label = v => (sameSemver ? `v${v.semver.join('.')}（${v.hash}）` : `v${v.semver.join('.')}`);
    return p ? `新版 ${label(s)}（目前 ${label(p)}）` : `新版 ${label(s)}`;
}

/** 給老師看的版本文字：2.14.0-abc1234 → v2.14.0（abc1234） */
export function formatBuildVersion(v) {
    const p = parseBuildVersion(v);
    return p ? `v${p.semver.join('.')}（${p.hash}）` : String(v || '');
}
