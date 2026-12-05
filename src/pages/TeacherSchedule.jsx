import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { firestoreService } from '../services/firestoreService';
import { useSemester } from '../contexts/SemesterContext';
import ScheduleGrid from '../components/ScheduleGrid';
import { maskName } from '../utils/maskName';
import './TeacherSchedule.css';
import '../styles/picker.css';

const nameOf = (item) => ((typeof item.name === 'object' && item.name !== null)
    ? (item.name.name || Object.values(item.name)[0])
    : item.name);

function TeacherSchedule() {
    const { currentSemesterId } = useSemester();
    const location = useLocation();
    const [teachers, setTeachers] = useState([]);
    const [courses, setCourses] = useState([]);
    const [classes, setClasses] = useState([]);
    const [allSchedules, setAllSchedules] = useState([]);

    const [selectedTeacherId, setSelectedTeacherId] = useState('');
    const [searchQuery, setSearchQuery] = useState('');
    const [filterType, setFilterType] = useState('all'); // 'all' | 'homeroom' | 'subject'
    const [loading, setLoading] = useState(true);
    const scheduleRef = useRef(null);
    const scrollAfterPick = useRef(false);

    // 初次載入：老師、科目、班級，以及全校課表（一次讀進來，之後點老師直接算，不用每次重新讀）
    useEffect(() => {
        if (!currentSemesterId) return;

        async function init() {
            setLoading(true);
            const [tList, cList, clList, schedules] = await Promise.all([
                firestoreService.getTeachers(currentSemesterId),
                firestoreService.getCourses(currentSemesterId),
                firestoreService.getClasses(currentSemesterId),
                firestoreService.getAllSchedules(currentSemesterId)
            ]);
            const courseList = cList.map(c => ({ ...c, name: nameOf(c) }));
            const courseName = id => courseList.find(c => c.id === id)?.name || '';

            // 每位老師：一週節數、主要科目（節數最多的科目）
            const stats = {};
            schedules.forEach(s => (s.periods || []).forEach(p => {
                if (!p || !p.teacherId || !p.courseId) return;
                const st = (stats[p.teacherId] ||= { total: 0, byCourse: {} });
                st.total += 1;
                st.byCourse[p.courseId] = (st.byCourse[p.courseId] || 0) + 1;
            }));

            const processedTeachers = tList.map(t => {
                const homeroom = clList.find(c => c.homeroomTeacherId === t.id);
                let homeroomLabel = null;
                if (homeroom) {
                    const hasYear = homeroom.name.includes('年');
                    const hasClass = homeroom.name.includes('班');
                    homeroomLabel = `${hasYear ? '' : `${homeroom.grade}年`}${homeroom.name}${hasClass ? '' : '班'}`;
                }
                const st = stats[t.id];
                const ranked = st ? Object.entries(st.byCourse).sort((a, b) => b[1] - a[1]) : [];
                const mainCourseId = ranked[0]?.[0] || null;
                return {
                    ...t,
                    name: maskName(nameOf(t)), // 公開頁去識別化：黃O楊
                    homeroomClass: homeroomLabel,
                    homeroomGrade: homeroom?.grade || null,
                    homeroomNum: homeroom?.classNum || 0,
                    isHomeroom: !!homeroom,
                    mainSubject: mainCourseId ? courseName(mainCourseId) : '',
                    // 搜尋用：這位老師教的所有科目（例：主要教國際，也教英語）
                    subjects: ranked.map(([id]) => courseName(id)).filter(Boolean),
                    periods: st?.total || 0
                };
            });

            setTeachers(processedTeachers);
            setCourses(courseList);
            setClasses(clList);
            setAllSchedules(schedules);

            // 網址帶 ?id= 時直接選那位老師
            const urlTeacherId = new URLSearchParams(location.search).get('id');
            setSelectedTeacherId(urlTeacherId && processedTeachers.some(t => t.id === urlTeacherId) ? urlTeacherId : '');
            setLoading(false);
        }
        init();
    }, [currentSemesterId]);

    // 搜尋＋導師／科任篩選（可打姓名、班級、科目；「五年」會轉成「5年」）
    const filteredTeachers = useMemo(() => {
        const chineseToArabic = { '一': '1', '二': '2', '三': '3', '四': '4', '五': '5', '六': '6' };
        const raw = searchQuery.trim().toLowerCase();
        let processedQuery = raw;
        Object.keys(chineseToArabic).forEach(key => {
            processedQuery = processedQuery.split(key).join(chineseToArabic[key]);
        });

        return teachers.filter(t => {
            const label = `${t.name} ${t.homeroomClass || ''} ${(t.subjects || []).join(' ')}`.toLowerCase();
            const matchesSearch = !raw || label.includes(processedQuery) || label.includes(raw);
            const matchesType =
                filterType === 'all' ||
                (filterType === 'homeroom' && t.isHomeroom) ||
                (filterType === 'subject' && !t.isHomeroom);
            return matchesSearch && matchesType;
        });
    }, [teachers, searchQuery, filterType]);

    // 按鈕分組：導師依年級分行（照班序），科任一組（同科目排在一起）
    const groups = useMemo(() => {
        const out = [];
        for (let g = 1; g <= 6; g++) {
            const items = filteredTeachers
                .filter(t => t.isHomeroom && t.homeroomGrade === g)
                .sort((a, b) => a.homeroomNum - b.homeroomNum);
            if (items.length) out.push({ key: `g${g}`, label: `${g}年級導師`, items, people: false });
        }
        const subject = filteredTeachers
            .filter(t => !t.isHomeroom)
            .sort((a, b) => (a.mainSubject || '').localeCompare(b.mainSubject || '', 'zh-Hant') || a.name.localeCompare(b.name, 'zh-Hant'));
        if (subject.length) out.push({ key: 'subject', label: '科任老師', items: subject, people: true });
        return out;
    }, [filteredTeachers]);

    // 選到的老師的課表（從已讀進來的全校課表直接算）
    const scheduleData = useMemo(() => {
        if (!selectedTeacherId) return null;
        const grid = Array(35).fill(null);
        allSchedules.forEach(s => (s.periods || []).forEach((p, i) => {
            if (p && p.teacherId === selectedTeacherId) grid[i] = { classId: s.classId, courseId: p.courseId };
        }));
        return grid.map(cell => {
            if (!cell) return null;
            const cls = classes.find(c => c.id === cell.classId);
            const crs = courses.find(c => c.id === cell.courseId);
            return { topLine: cls ? cls.name : cell.classId, bottomLine: crs ? crs.name : cell.courseId };
        });
    }, [selectedTeacherId, allSchedules, classes, courses]);

    const selectedTeacher = teachers.find(t => t.id === selectedTeacherId);

    // 點了老師之後自動捲到課表（電腦版扣掉固定在上方的導覽列；用 offsetTop 避開卡片滑入動畫的偏移）
    useEffect(() => {
        if (!scheduleData || !scrollAfterPick.current) return;
        scrollAfterPick.current = false;
        const el = scheduleRef.current;
        if (!el) return;
        const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
        const nav = document.querySelector('.main-nav');
        const navStyle = nav ? getComputedStyle(nav) : null;
        const navOffset = nav && navStyle.position === 'sticky' ? nav.getBoundingClientRect().height + parseFloat(navStyle.top || 0) : 0;
        let docTop = 0;
        for (let n = el; n; n = n.offsetParent) docTop += n.offsetTop;
        window.scrollTo({ top: Math.max(0, docTop - navOffset - 12), behavior: reduce ? 'auto' : 'smooth' });
    }, [scheduleData]);

    const pickTeacher = (id) => {
        scrollAfterPick.current = true;
        setSelectedTeacherId(id);
    };

    if (loading && teachers.length === 0) {
        return (
            <div className="teacher-schedule-container">
                <div className="loading-state">
                    <div className="spinner"></div>
                    <p>正在載入師資與課程資料...</p>
                </div>
            </div>
        );
    }

    const homeroomCount = teachers.filter(t => t.isHomeroom).length;

    return (
        <div className="teacher-schedule-container">
            <header className="header-section">
                <h2 className="page-title">教師課表查詢</h2>
            </header>

            <div className="filter-panel class-picker">
                <div className="class-picker__search">
                    <div className="input-wrapper">
                        <span className="search-icon">🔍</span>
                        <input
                            type="text"
                            aria-label="搜尋老師"
                            placeholder="搜尋姓名、班級或科目，例如：劉、5年5、英語"
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            className="search-input"
                        />
                    </div>
                </div>

                <div className="type-chips" role="group" aria-label="導師或科任">
                    {[
                        ['all', `全部 (${teachers.length})`],
                        ['homeroom', `導師 (${homeroomCount})`],
                        ['subject', `科任 (${teachers.length - homeroomCount})`]
                    ].map(([key, label]) => (
                        <button key={key} className={`grade-chip ${filterType === key ? 'active' : ''}`} aria-pressed={filterType === key} onClick={() => setFilterType(key)}>
                            {label}
                        </button>
                    ))}
                </div>

                <div className="class-picker__groups">
                    {groups.length === 0 && (
                        <p className="class-picker__empty">找不到符合「{searchQuery}」的老師</p>
                    )}
                    {groups.map(group => (
                        <div key={group.key} className="class-picker__group">
                            <span className="class-picker__label">{group.label}</span>
                            <div className={`class-picker__items ${group.people ? 'class-picker__items--people' : ''}`} role="group" aria-label={group.label}>
                                {group.items.map(t => {
                                    const active = t.id === selectedTeacherId;
                                    const sub = t.isHomeroom ? t.homeroomClass : t.mainSubject;
                                    return (
                                        <button key={t.id} className={`class-chip class-chip--person ${active ? 'active' : ''}`} aria-pressed={active} onClick={() => pickTeacher(t.id)}>
                                            <span>{t.name}</span>
                                            {sub && <small>{sub}</small>}
                                        </button>
                                    );
                                })}
                            </div>
                        </div>
                    ))}
                </div>
            </div>

            {selectedTeacherId && scheduleData ? (
                <div className="schedule-card" ref={scheduleRef}>
                    <div className="schedule-card__head">
                        <h3 className="schedule-card__title">
                            👩‍🏫 {selectedTeacher?.name}
                            <span className="schedule-card__sub">
                                {selectedTeacher?.isHomeroom ? `${selectedTeacher.homeroomClass} 導師` : `科任${selectedTeacher?.mainSubject ? `・${selectedTeacher.mainSubject}` : ''}`}
                            </span>
                        </h3>
                        <span className="schedule-card__meta">本週 {selectedTeacher?.periods || 0} 節</span>
                    </div>
                    <ScheduleGrid schedule={scheduleData} type="teacher" />
                </div>
            ) : (
                <div className="loading-state" style={{ background: 'rgba(255,255,255,0.5)', borderRadius: '20px', border: '2px dashed #e2e8f0' }}>
                    <p>👆 點上方老師的名字，就會顯示課表</p>
                </div>
            )}
        </div>
    );
}

export default TeacherSchedule;
