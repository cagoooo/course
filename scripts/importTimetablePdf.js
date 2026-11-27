/**
 * 「全校教師總課表」PDF → 網站資料格式（smes_data.json 同格式）
 *
 * 用法：node scripts/importTimetablePdf.js <PDF 路徑> <學期代碼> [輸出 JSON 路徑]
 * 例如：node scripts/importTimetablePdf.js "C:/Users/.../全校總課表.pdf" 115-1 smes_data_115-1.json
 *
 * PDF 版面（排課系統匯出、橫式旋轉 90 度）：
 * - 每一直欄是一位老師，姓名在頂端（大字），最下方是本週合計節數
 * - 每一列是「星期 × 節次」，表頭在右側（x≈707 的 1~8 數字）
 * - 每格兩行：科目（兩個字）＋班級碼（年級一位數 + 班序兩位數，例如 2 / 01 → 201）
 *
 * 驗證：每位老師解析出的節數必須等於表上合計；同一班同一節不能有兩位老師。
 * 網站資料是一天 7 節（5 × 7 = 35 格），第 8 節或星期六若有課會列為錯誤。
 */
import fs from 'fs';
import path from 'path';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

const [pdfPath, semesterId, outArg] = process.argv.slice(2);
if (!pdfPath || !semesterId) {
    console.error('用法：node scripts/importTimetablePdf.js <PDF 路徑> <學期代碼> [輸出 JSON 路徑]');
    process.exit(1);
}
const outPath = path.resolve(outArg || `smes_data_${semesterId}.json`);

const PERIODS_PER_DAY = 7;
const DAYS = 5;
const toHalfWidth = s => s.replace(/[０-９]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xFEE0));
// 總課表的排課系統字型沒有「鱻」，會印成「鮮活」；學校特色課程正式名稱是「鱻活石門」
const SUBJECT_RENAME = { '鮮活': '鱻活石門' };

async function readPages(file) {
    const doc = await getDocument({ data: new Uint8Array(fs.readFileSync(file)), verbosity: 0 }).promise;
    const pages = [];
    for (let p = 1; p <= doc.numPages; p++) {
        const tc = await (await doc.getPage(p)).getTextContent();
        pages.push(tc.items.filter(i => i.str.trim()).map(i => ({
            s: i.str.trim(), x: i.transform[4], y: i.transform[5], w: i.width, h: i.height
        })));
    }
    return pages;
}

function parsePage(items, errors) {
    // 節次表頭：右側一排 1~8 的數字（由上而下：星期一第1節 … 星期五第8節、星期六）
    const labels = items.filter(i => i.x > 700 && i.x < 715 && /^[1-8]$/.test(i.s)).sort((a, b) => b.y - a.y);
    const slotOf = y => {
        let best = -1, bd = Infinity;
        labels.forEach((l, k) => { const d = Math.abs(l.y - y); if (d < bd) { bd = d; best = k; } });
        return bd < 12 ? best : -1;
    };
    // 老師姓名：頂端的大字（中文 21pt、英文 18pt）
    const cols = {};
    for (const it of items) {
        if (it.h >= 18 && it.y > 1105 && it.x < 700) (cols[it.x.toFixed(1)] ||= []).push(it);
    }
    const teachers = Object.entries(cols).map(([x, arr]) => ({
        x: +x, name: arr.sort((a, b) => b.y - a.y).map(a => a.s).join(''), total: null, cells: {}
    })).sort((a, b) => b.x - a.x);

    for (const it of items) {
        if ((it.h >= 18 && it.y > 1105) || it.x > 700 || it.h > 18) continue;
        const t = teachers.find(c => it.x >= c.x - 4 && it.x <= c.x + 18);
        if (!t) continue;
        if (it.y < 105) { t.total = +toHalfWidth(it.s); continue; }
        const slot = slotOf(it.y);
        if (slot < 0) { errors.push(`無法判斷節次：${t.name} 「${it.s}」`); continue; }
        (t.cells[slot] ||= []).push(it);
    }
    return teachers.map(t => ({
        name: t.name,
        total: t.total,
        cells: Object.entries(t.cells).map(([slot, arr]) => {
            const strs = arr.sort((a, b) => b.y - a.y || b.x - a.x).map(a => a.s);
            const grade = strs.filter(s => /^[1-6]$/.test(s));
            const suffix = strs.filter(s => /^\d\d$/.test(s));
            const rawSubject = strs.filter(s => !/^\d+$/.test(s)).join('');
            const subject = SUBJECT_RENAME[rawSubject] || rawSubject;
            const day = Math.floor(slot / 8), period = slot % 8 + 1;
            if (grade.length !== 1 || suffix.length !== 1 || !subject) {
                errors.push(`格子內容無法辨識：${t.name} 星期${day + 1}第${period}節 ${strs.join('|')}`);
                return null;
            }
            return { day, period, subject, classCode: grade[0] + suffix[0] };
        }).filter(Boolean)
    }));
}

async function main() {
    const errors = [];
    const pages = await readPages(pdfPath);
    const parsed = pages.flatMap(items => parsePage(items, errors));
    if (parsed.length === 0) errors.push('沒有讀到任何老師：這份 PDF 可能不是「教師總課表」版面（例如 Excel 匯出的總表）');

    for (const t of parsed) {
        if (t.total !== t.cells.length) errors.push(`節數不符：${t.name} 表上 ${t.total}、解析 ${t.cells.length}`);
        for (const c of t.cells) {
            if (c.day >= DAYS || c.period > PERIODS_PER_DAY) errors.push(`超出 5 天 × 7 節：${t.name} 星期${c.day + 1}第${c.period}節`);
        }
    }

    // 老師、科目（依出現次數排序）、班級
    const teachers = parsed.map((t, i) => ({ id: String(i), name: t.name }));
    const subjCount = {};
    parsed.forEach(t => t.cells.forEach(c => { subjCount[c.subject] = (subjCount[c.subject] || 0) + 1; }));
    const courses = Object.keys(subjCount).sort((a, b) => subjCount[b] - subjCount[a]).map((name, i) => ({ id: String(i), name }));
    const courseId = name => courses.find(c => c.name === name).id;

    const classCodes = [...new Set(parsed.flatMap(t => t.cells.map(c => c.classCode)))].sort();
    const classId = code => `G${code[0]}-C${+code.slice(1)}`;

    // 班級視角課表
    const grids = {};
    classCodes.forEach(code => {
        grids[code] = Array.from({ length: DAYS * PERIODS_PER_DAY }, () => ({ courseId: null, teacherId: null }));
    });
    parsed.forEach((t, ti) => t.cells.forEach(c => {
        if (c.day >= DAYS || c.period > PERIODS_PER_DAY) return;
        const idx = c.day * PERIODS_PER_DAY + (c.period - 1);
        const cell = grids[c.classCode][idx];
        if (cell.courseId !== null) {
            errors.push(`衝堂：${c.classCode} 星期${c.day + 1}第${c.period}節 已有 ${teachers[cell.teacherId].name}，又排 ${t.name}`);
            return;
        }
        grids[c.classCode][idx] = { courseId: courseId(c.subject), teacherId: String(ti) };
    }));

    // 導師：教該班國語＋數學節數最多的老師
    const classes = classCodes.map(code => {
        const count = {};
        parsed.forEach((t, ti) => t.cells.forEach(c => {
            if (c.classCode === code && (c.subject === '國語' || c.subject === '數學')) count[ti] = (count[ti] || 0) + 1;
        }));
        const top = Object.entries(count).sort((a, b) => b[1] - a[1])[0];
        return {
            id: classId(code),
            name: `${code[0]}年${+code.slice(1)}班`,
            grade: +code[0],
            classNum: +code.slice(1),
            homeroomTeacherId: top ? top[0] : null
        };
    });

    // 排課需求（班級 × 科目 × 老師 的每週節數），供自動排課使用
    const reqMap = {};
    parsed.forEach((t, ti) => t.cells.forEach(c => {
        const key = `${classId(c.classCode)}|${courseId(c.subject)}|${ti}`;
        reqMap[key] = (reqMap[key] || 0) + 1;
    }));
    const requirements = Object.entries(reqMap).map(([k, n]) => {
        const [cid, crs, tid] = k.split('|');
        return { classId: cid, courseId: crs, teacherId: tid, periodsNeeded: n };
    });

    const result = {
        meta: { semester: semesterId, source: path.basename(pdfPath), timestamp: new Date().toISOString() },
        teachers,
        courses,
        classes,
        schedules: classCodes.map(code => ({ classId: classId(code), periods: grids[code] })),
        requirements
    };
    fs.writeFileSync(outPath, JSON.stringify(result, null, 2));

    const totalCells = parsed.reduce((s, t) => s + t.cells.length, 0);
    console.log(`老師 ${teachers.length} 位、科目 ${courses.length} 種、班級 ${classes.length} 班、課堂 ${totalCells} 節`);
    console.log('科目：' + courses.map(c => `${c.name}(${subjCount[c.name]})`).join('、'));
    const noHomeroom = classes.filter(c => !c.homeroomTeacherId).map(c => c.name);
    if (noHomeroom.length) console.log('⚠️ 找不到導師（PDF 裡沒有教該班國語/數學的老師）：' + noHomeroom.join('、'));
    if (errors.length) {
        console.log(`❌ 發現 ${errors.length} 個問題：`);
        errors.forEach(e => console.log('  - ' + e));
        process.exitCode = 2;
    } else {
        console.log('✅ 驗證通過：節數與表上合計一致、無衝堂');
    }
    console.log(`已輸出：${outPath}`);
}

main().catch(e => { console.error(e); process.exit(1); });
