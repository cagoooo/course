/**
 * 以專案擁有者的 gcloud 身分，把轉檔後的學期資料寫進 Firestore（走 REST API，不受前端安全規則限制）
 *
 * 用法：node scripts/uploadSemesterRest.js <資料 JSON> <gcloud 帳號>
 * 例如：node scripts/uploadSemesterRest.js smes_data_115-1.json <擁有 cour-e2efd 專案的帳號>
 * （注意：本專案由阿凱老師的個人帳號擁有，學校帳號沒有權限）
 *
 * - 存取權杖只在記憶體中使用，不寫入任何檔案
 * - 學期代碼取自 JSON 的 meta.semester；若該學期已存在會中止，避免覆蓋
 */
import fs from 'fs';
import { execSync } from 'child_process';

const [file, account] = process.argv.slice(2);
if (!file || !account) {
    console.error('用法：node scripts/uploadSemesterRest.js <資料 JSON> <gcloud 帳號>');
    process.exit(1);
}
const PROJECT = JSON.parse(fs.readFileSync(new URL('../.firebaserc', import.meta.url))).projects.default;
const BASE = `projects/${PROJECT}/databases/(default)/documents`;
const API = `https://firestore.googleapis.com/v1/${BASE}`;

const data = JSON.parse(fs.readFileSync(file, 'utf8'));
const SEM = data.meta?.semester;
if (!SEM) { console.error('JSON 缺少 meta.semester'); process.exit(1); }

const token = execSync(`gcloud auth print-access-token --account=${account}`, {
    encoding: 'utf8', timeout: 60000, stdio: ['ignore', 'pipe', 'inherit'],
    env: { ...process.env, CLOUDSDK_CORE_DISABLE_PROMPTS: '1' }
}).trim();
const headers = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };

const toValue = v => {
    if (v === null || v === undefined) return { nullValue: null };
    if (Array.isArray(v)) return { arrayValue: { values: v.map(toValue) } };
    if (typeof v === 'object') return { mapValue: { fields: toFields(v) } };
    if (typeof v === 'boolean') return { booleanValue: v };
    if (typeof v === 'number') return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
    return { stringValue: String(v) };
};
const toFields = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, toValue(v)]));

async function main() {
    const exists = await fetch(`${API}/semesters/${SEM}`, { headers });
    if (exists.status === 200) { console.error(`學期 ${SEM} 已存在，為避免覆蓋已中止`); process.exit(1); }
    if (exists.status !== 404) { console.error('讀取失敗', exists.status, await exists.text()); process.exit(1); }

    const writes = [];
    const put = (pathStr, obj) => writes.push({ update: { name: `${BASE}/${pathStr}`, fields: toFields(obj) } });
    put(`semesters/${SEM}`, { id: SEM, name: `${SEM} 學期`, created_at: new Date().toISOString(), source: data.meta.source || null });
    data.teachers.forEach(t => put(`semesters/${SEM}/teachers/${t.id}`, t));
    data.courses.forEach(c => put(`semesters/${SEM}/courses/${c.id}`, c));
    data.classes.forEach(c => put(`semesters/${SEM}/classes/${c.id}`, c));
    data.schedules.forEach(s => put(`semesters/${SEM}/schedules/${s.classId}`, { ...s, id: s.classId }));
    (data.requirements || []).forEach(r => put(
        `semesters/${SEM}/requirements/${r.classId}-${r.courseId}-${r.teacherId || 'unassigned'}`, r));

    for (let i = 0; i < writes.length; i += 400) {
        const res = await fetch(`${API}:commit`, { method: 'POST', headers, body: JSON.stringify({ writes: writes.slice(i, i + 400) }) });
        if (!res.ok) { console.error('寫入失敗', res.status, await res.text()); process.exit(1); }
        console.log(`已寫入 ${Math.min(i + 400, writes.length)} / ${writes.length}`);
    }
    console.log(`✅ 學期 ${SEM} 上傳完成：老師 ${data.teachers.length}、科目 ${data.courses.length}、班級 ${data.classes.length}、課表 ${data.schedules.length}、排課需求 ${(data.requirements || []).length}`);
}
main().catch(e => { console.error(e); process.exit(1); });
