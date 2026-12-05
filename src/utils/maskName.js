// 公開頁面的老師姓名去識別化：黃O楊、王O、歐OO明；英文名 Gary → G**y
// 只影響畫面顯示，資料庫裡的原始姓名不變（管理員的排課頁仍顯示全名）。

const CJK = /^[㐀-鿿豈-﫿]+$/;

export function maskName(name) {
    if (typeof name !== 'string') return name;
    const s = name.trim();
    const chars = [...s];
    if (chars.length <= 1) return s;

    if (CJK.test(s)) {
        if (chars.length === 2) return `${chars[0]}O`;
        return `${chars[0]}${'O'.repeat(chars.length - 2)}${chars[chars.length - 1]}`;
    }

    // 英文或混合：每個單字保留頭尾，中間打 *
    return s.split(/(\s+)/).map(word => {
        const w = [...word];
        if (/^\s+$/.test(word) || w.length <= 1) return word;
        if (w.length === 2) return `${w[0]}*`;
        return `${w[0]}${'*'.repeat(w.length - 2)}${w[w.length - 1]}`;
    }).join('');
}

export default maskName;
