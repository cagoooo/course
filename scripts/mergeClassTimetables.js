/**
 * 用「班級課表」PDF（一班一頁，1年級.pdf ~ 6年級.pdf）校正總課表轉出的資料
 *
 * 用法：node scripts/mergeClassTimetables.js <總課表轉出的 JSON> <班級課表資料夾> [輸出 JSON]
 * 例如：node scripts/mergeClassTimetables.js smes_data_115-1.json "//10.36.180.2/Public/200教務處/212教學組/0.115學年度課表"
 *
 * 為什麼需要：教學組開學後調課，通常只重新匯出各年級班級課表，總課表可能還是舊的
 * （115-1 時總課表是 8/25、班級課表最新到 11/23，有 25 格不同，其中 505 導師整欄缺漏）。
 *
 * 規則：
 * - 以班級課表為準更新每一格（含補上總課表缺的課、改正對調的課）
 * - 例外：「本土語文」格子班級課表只寫「本土語文老師」、「XX_外師」寫的是陪同導師，
 *   這兩種保留總課表上的實際授課老師
 * - 班級課表的科目全名會對應回總課表的簡稱（見 SUBJECT_MAP），對應不到就列為問題、不寫入
 * - 導師以班級課表標題的「導師：XXX」為準
 * - 完成後檢查老師同節衝堂，並重算排課需求
 */
import fs from 'fs';
import path from 'path';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

const [dataPath, dir, outArg] = process.argv.slice(2);
if (!dataPath || !dir) {
    console.error('用法：node scripts/mergeClassTimetables.js <總課表轉出的 JSON> <班級課表資料夾> [輸出 JSON]');
    process.exit(1);
}
const outPath = path.resolve(outArg || dataPath.replace(/\.json$/, '_merged.json'));

const SUBJECT_MAP = {
    '國語': '國語', '數學': '數學', '生活': '生活', '生活_科任': '生唱', '國際生活': '國際', '體育': '體育',
    '鱻活石門': '鱻活石門', '健康': '健康', '美勞': '美勞', '英語': '英語', '創客達人': '創客', '綜合活動': '綜合',
    '自然科學': '自然', '音樂': '音樂', '社會': '社會', '專題研究': '專題', '手作課程': '手作', '創數達人': '創數'
};
const CN = { '一': 1, '二': 2, '三': 3, '四': 4, '五': 5, '六': 6, '七': 7, '八': 8 };
const DAY_NAMES = ['星期一', '星期二', '星期三', '星期四', '星期五'];

async function parseGradePdf(file, problems) {
    const doc = await getDocument({ data: new Uint8Array(fs.readFileSync(file)), verbosity: 0 }).promise;
    const result = {};
    for (let p = 1; p <= doc.numPages; p++) {
        const items = (await (await doc.getPage(p)).getTextContent()).items.filter(i => i.str.trim())
            .map(i => ({ s: i.str.trim(), x: i.transform[4], y: i.transform[5], w: i.width, h: Math.round(i.height) }));
        const title = items.find(i => i.s === '日課表');
        if (!title) { problems.push(`${path.basename(file)} 第${p}頁沒有「日課表」標題`); continue; }
        const titleText = items.filter(i => Math.abs(i.y - title.y) < 1).sort((a, b) => a.x - b.x).map(i => i.s).join('');
        const m = titleText.match(/([一二三四五六])年(\d+)班日課表導師：(.*?)教師/);
        if (!m) { problems.push(`${path.basename(file)} 第${p}頁標題無法解析：${titleText}`); continue; }
        const code = `${CN[m[1]]}${String(+m[2]).padStart(2, '0')}`;

        // 欄：星期表頭中心；列：第X節標籤（晨間、午餐列當作非上課）
        const dayHeads = DAY_NAMES.map(d => items.find(i => i.s === d));
        const days = dayHeads.map(it => it.x + it.w / 2);
        const tableTop = dayHeads[0].y;
        const rows = [];
        for (const it of items) {
            const mm = it.s.match(/^第([一二三四五六七八])節$/);
            if (mm) rows.push({ y: it.y, period: CN[mm[1]] });
            if (/^(晨間|午餐)$/.test(it.s)) rows.push({ y: it.y, period: 0 });
        }
        const cells = {};
        for (const it of items) {
            if (it.y >= tableTop - 1 || it.x < 190) continue;
            const cx = it.x + it.w / 2;
            let di = -1, dd = Infinity;
            days.forEach((d, k) => { const z = Math.abs(d - cx); if (z < dd) { dd = z; di = k; } });
            if (dd > 40) continue;
            let row = null, rd = Infinity;
            rows.forEach(r => { const z = Math.abs(r.y - it.y); if (z < rd) { rd = z; row = r; } });
            if (!row || row.period === 0) continue;
            (cells[`${di}-${row.period}`] ||= []).push(it);
        }
        // 格內：12pt 大字＝科目（會被換行拆開，依序接回），8pt 小字第一行＝老師、其餘＝教室
        const grid = {};
        for (const [k, arr] of Object.entries(cells)) {
            const subject = arr.filter(i => i.h >= 11).sort((a, b) => b.y - a.y || a.x - b.x).map(i => i.s).join('');
            const lines = [];
            for (const s of arr.filter(i => i.h < 11).sort((a, b) => b.y - a.y || a.x - b.x)) {
                const line = lines.find(l => Math.abs(l.y - s.y) < 2);
                if (line) line.t += s.s; else lines.push({ y: s.y, t: s.s });
            }
            grid[k] = { subject, teacher: lines[0]?.t || '' };
        }
        result[code] = { homeroom: m[3], grid };
    }
    return result;
}

async function main() {
    const data = JSON.parse(fs.readFileSync(dataPath, 'utf8'));
    const problems = [];
    const classView = {};
    for (let g = 1; g <= 6; g++) {
        const file = path.join(dir, `${g}年級.pdf`);
        if (!fs.existsSync(file)) { problems.push(`找不到 ${file}`); continue; }
        Object.assign(classView, await parseGradePdf(file, problems));
    }

    const teacherId = name => data.teachers.find(t => t.name === name)?.id;
    const courseId = name => data.courses.find(c => c.name === name)?.id;
    const fmt = p => p.courseId === null ? '空堂' : `${data.courses[p.courseId].name}/${data.teachers[p.teacherId].name}`;
    const changes = [];

    for (const sch of data.schedules) {
        const [, g, c] = sch.classId.match(/G(\d)-C(\d+)/);
        const code = g + String(+c).padStart(2, '0');
        const cv = classView[code];
        if (!cv) { problems.push(`班級課表裡沒有 ${code}`); continue; }
        for (const k of Object.keys(cv.grid)) {
            if (+k.split('-')[1] > 7) problems.push(`${code} 有第 8 節的課，網站只有 7 節`);
        }
        for (let day = 0; day < 5; day++) {
            for (let p = 1; p <= 7; p++) {
                const idx = day * 7 + p - 1;
                const cell = cv.grid[`${day}-${p}`];
                if (cell && (cell.subject === '本土語文' || /_外師$/.test(cell.subject))) continue;
                let next = { courseId: null, teacherId: null };
                if (cell) {
                    const sub = SUBJECT_MAP[cell.subject];
                    const cid = sub && courseId(sub);
                    const tid = teacherId(cell.teacher);
                    if (cid === undefined || !sub || tid === undefined) {
                        problems.push(`${code} 星期${day + 1}第${p}節 無法對應：${cell.subject}/${cell.teacher}`);
                        continue;
                    }
                    next = { courseId: cid, teacherId: tid };
                }
                const cur = sch.periods[idx];
                if (next.courseId !== cur.courseId || next.teacherId !== cur.teacherId) {
                    changes.push(`${code} 星期${day + 1}第${p}節：${fmt(cur)} → ${fmt(next)}`);
                    sch.periods[idx] = next;
                }
            }
        }
        const cls = data.classes.find(x => x.id === sch.classId);
        const hid = teacherId(cv.homeroom);
        if (cls && hid !== undefined && cls.homeroomTeacherId !== hid) {
            changes.push(`${code} 導師：${cls.homeroomTeacherId ? data.teachers[cls.homeroomTeacherId].name : '無'} → ${cv.homeroom}`);
            cls.homeroomTeacherId = hid;
        }
    }

    // 老師同節衝堂
    const busy = {};
    for (const sch of data.schedules) {
        sch.periods.forEach((p, i) => {
            if (!p.teacherId) return;
            const k = `${p.teacherId}#${i}`;
            if (busy[k]) problems.push(`衝堂：${data.teachers[p.teacherId].name} 星期${Math.floor(i / 7) + 1}第${i % 7 + 1}節 ${busy[k]} 與 ${sch.classId}`);
            else busy[k] = sch.classId;
        });
    }

    // 重算排課需求
    const req = {};
    for (const sch of data.schedules) {
        sch.periods.forEach(p => {
            if (p.courseId === null) return;
            const k = `${sch.classId}|${p.courseId}|${p.teacherId}`;
            req[k] = (req[k] || 0) + 1;
        });
    }
    data.requirements = Object.entries(req).map(([k, n]) => {
        const [classId, cid, tid] = k.split('|');
        return { classId, courseId: cid, teacherId: tid, periodsNeeded: n };
    });
    data.meta.source = `${data.meta.source || ''} + 班級課表（${path.basename(dir)}）`;
    data.meta.timestamp = new Date().toISOString();
    fs.writeFileSync(outPath, JSON.stringify(data, null, 2));

    console.log(`讀到班級課表 ${Object.keys(classView).length} 班，變更 ${changes.length} 處：`);
    changes.forEach(c => console.log('  ' + c));
    if (problems.length) {
        console.log(`❌ 發現 ${problems.length} 個問題：`);
        problems.forEach(p => console.log('  - ' + p));
        process.exitCode = 2;
    } else {
        console.log('✅ 無衝堂、科目與老師全部對應成功');
    }
    console.log(`已輸出：${outPath}`);
}

main().catch(e => { console.error(e); process.exit(1); });
