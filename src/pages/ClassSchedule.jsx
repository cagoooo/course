import React, { useState, useEffect, useMemo, useRef } from 'react';
import { firestoreService } from '../services/firestoreService';
import { useSemester } from '../contexts/SemesterContext';
import { useAuth } from '../contexts/AuthContext';
import { canMoveCourse } from '../utils/rbac';
import ScheduleGrid from '../components/ScheduleGrid';
import { maskName } from '../utils/maskName';
import './ClassSchedule.css';
import '../styles/picker.css';

function ClassSchedule() {
    const { currentSemesterId, loading: semesterLoading } = useSemester();
    const { role, isEditor } = useAuth();

    const [classes, setClasses] = useState([]);
    const [courses, setCourses] = useState([]);
    const [teachers, setTeachers] = useState([]);
    const [classrooms, setClassrooms] = useState([]);

    const [viewMode, setViewMode] = useState('class'); // 'class' | 'room'
    const [selectedGrade, setSelectedGrade] = useState('all');
    const [searchQuery, setSearchQuery] = useState('');
    const [selectedId, setSelectedId] = useState('');

    const [rawPeriods, setRawPeriods] = useState([]); // With IDs
    const [scheduleData, setScheduleData] = useState(null); // Formatted for Grid
    const [loading, setLoading] = useState(true);
    const [isEditing, setIsEditing] = useState(false);
    const [saveLoading, setSaveLoading] = useState(false);
    const scheduleRef = useRef(null);
    const scrollAfterPick = useRef(false);

    // Initial Load
    useEffect(() => {
        if (!currentSemesterId) return;

        const normalizeName = (item) => {
            if (typeof item.name === 'object' && item.name !== null) {
                return item.name.name || Object.values(item.name)[0] || item.id;
            }
            return item.name || item.id;
        };

        async function init() {
            setLoading(true);
            const [clList, cList, tList, crList] = await Promise.all([
                firestoreService.getClasses(currentSemesterId),
                firestoreService.getCourses(currentSemesterId),
                firestoreService.getTeachers(currentSemesterId),
                firestoreService.getClassrooms(currentSemesterId)
            ]);

            setClasses(clList.map(c => ({ ...c, name: normalizeName(c) })));
            setClassrooms(crList
                .map(r => ({ ...r, name: normalizeName(r) }))
                .sort((a, b) => (a.order ?? 999) - (b.order ?? 999) || String(a.name).localeCompare(String(b.name), 'zh-Hant')));

            setCourses(cList.map(c => ({ ...c, name: normalizeName(c) })));
            setTeachers(tList.map(t => ({ ...t, name: maskName(normalizeName(t)) }))); // 公開頁去識別化

            // Reset selection on semester change
            setSelectedId('');
            setScheduleData(null);
            setLoading(false);
        }
        init();
    }, [currentSemesterId]);

    // Reset selection when switching modes
    useEffect(() => {
        setSelectedId('');
        setScheduleData(null);
        setIsEditing(false);
    }, [viewMode]);

    // Format raw periods to scheduleData
    const formatSchedule = (data) => {
        return data.map(cell => {
            if (!cell || (!cell.courseId && !cell.classId && !cell.label)) return null;

            // 教室的非班級使用時段（族語直播共學、本土語分組、課照班…）
            if (cell.label) return { topLine: cell.label, bottomLine: cell.note || '' };

            if (viewMode === 'class') {
                const crs = courses.find(c => c.id === cell.courseId);
                const tch = teachers.find(t => t.id === cell.teacherId);
                return {
                    topLine: crs ? crs.name : '',
                    bottomLine: tch ? tch.name : ''
                };
            } else {
                const cls = classes.find(c => c.id === cell.classId);
                const crs = courses.find(c => c.id === cell.courseId);
                const tch = teachers.find(t => t.id === cell.teacherId);
                return {
                    topLine: cls ? cls.name : (cell.classId || ''),
                    bottomLine: `${crs ? crs.name : (cell.courseId || '')} ${tch ? tch.name : ''}`.trim()
                };
            }
        });
    };

    // Fetch Schedule
    useEffect(() => {
        if (!selectedId) {
            setScheduleData(null);
            setRawPeriods([]);
            return;
        }

        async function fetchSchedule() {
            let data;
            if (viewMode === 'class') {
                const res = await firestoreService.getClassSchedule(selectedId, currentSemesterId);
                data = res?.periods || Array(35).fill(null);
            } else {
                data = await firestoreService.getClassroomSchedule(selectedId, currentSemesterId);
            }

            setRawPeriods(data);
            setScheduleData(formatSchedule(data));
        }
        fetchSchedule();
    }, [selectedId, viewMode, courses, teachers, classes, currentSemesterId]);

    // 點了班級／教室按鈕後，課表出現就自動捲過去（手機上課表在按鈕下方，不捲看不到）
    useEffect(() => {
        if (!scheduleData || !scrollAfterPick.current) return;
        scrollAfterPick.current = false;
        const el = scheduleRef.current;
        if (!el) return;
        const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
        // 電腦版導覽列固定在上方，要扣掉它的高度，課表標題才不會被蓋住
        const nav = document.querySelector('.main-nav');
        const navStyle = nav ? getComputedStyle(nav) : null;
        const navOffset = nav && navStyle.position === 'sticky' ? nav.getBoundingClientRect().height + parseFloat(navStyle.top || 0) : 0;
        // 用 offsetTop 累加計算位置：卡片有「往上滑入」動畫，getBoundingClientRect 會量到動畫中的偏移
        let docTop = 0;
        for (let n = el; n; n = n.offsetParent) docTop += n.offsetTop;
        const top = docTop - navOffset - 12;
        window.scrollTo({ top: Math.max(0, top), behavior: reduce ? 'auto' : 'smooth' });
    }, [scheduleData]);

    const pickItem = (id) => {
        scrollAfterPick.current = true;
        setIsEditing(false);
        setSelectedId(id);
    };

    const handleMove = (from, to) => {
        if (viewMode !== 'class') return; // Only allow editing in class view

        const newPeriods = [...rawPeriods];
        const temp = newPeriods[from];
        newPeriods[from] = newPeriods[to];
        newPeriods[to] = temp;

        setRawPeriods(newPeriods);
        setScheduleData(formatSchedule(newPeriods));
    };

    const handleSave = async () => {
        if (!selectedId || viewMode !== 'class') return;

        setSaveLoading(true);
        try {
            await firestoreService.saveClassSchedule(selectedId, rawPeriods, currentSemesterId);
            alert('課表更新成功！');
            setIsEditing(false);
        } catch (err) {
            console.error("Save Error:", err);
            alert('儲存失敗，請檢查權限及網路。');
        } finally {
            setSaveLoading(false);
        }
    };

    const handleCancel = () => {
        // Re-fetch to discard changes
        setSelectedId(selectedId); // Trigger effect
        setIsEditing(false);
    };

    const checkCanDragForIndex = (index) => {
        if (viewMode !== 'class') return false;
        const cell = rawPeriods[index];
        if (!cell) return false;

        const course = courses.find(c => c.id === cell.courseId);
        return canMoveCourse(role, course?.name || '');
    };

    // ... Filtered options logic same as before ...
    const filteredOptions = useMemo(() => {
        const chineseToNum = { '一': '1', '二': '2', '三': '3', '四': '4', '五': '5', '六': '6' };
        let processedQuery = searchQuery.toLowerCase();
        Object.keys(chineseToNum).forEach(key => {
            if (processedQuery.includes(key)) processedQuery = processedQuery.replace(key, chineseToNum[key]);
        });

        if (viewMode === 'class') {
            return classes.filter(c => {
                const name = String(c.name || '').toLowerCase();
                const matchesGrade = selectedGrade === 'all' || c.grade === parseInt(selectedGrade);
                const matchesSearch = name.includes(processedQuery) || name.includes(searchQuery.toLowerCase());
                return matchesGrade && matchesSearch;
            });
        } else {
            return classrooms.filter(r => {
                const name = String(r.name || r.id || '').toLowerCase();
                return name.includes(processedQuery) || name.includes(searchQuery.toLowerCase());
            });
        }
    }, [viewMode, classes, classrooms, selectedGrade, searchQuery]);

    // 按鈕分組：班級依年級分行；教室一組
    const optionGroups = useMemo(() => {
        if (viewMode !== 'class') return [{ key: 'rooms', label: null, items: filteredOptions }];
        return [1, 2, 3, 4, 5, 6]
            .map(g => ({
                key: `g${g}`,
                label: `${g}年級`,
                items: filteredOptions.filter(c => c.grade === g).sort((a, b) => (a.classNum || 0) - (b.classNum || 0))
            }))
            .filter(gr => gr.items.length > 0);
    }, [viewMode, filteredOptions]);

    const selectedItem = viewMode === 'class'
        ? classes.find(c => c.id === selectedId)
        : classrooms.find(r => r.id === selectedId);
    const homeroomName = viewMode === 'class' && selectedItem?.homeroomTeacherId
        ? teachers.find(t => t.id === selectedItem.homeroomTeacherId)?.name
        : null;
    const splitRoomName = (name) => {
        const m = String(name || '').match(/^(.*?)(C\d{3})$/);
        return m ? { main: m[1], code: m[2] } : { main: name, code: '' };
    };

    if (loading) {
        return (
            <div className="class-schedule-container">
                <div className="loading-state"><div className="spinner"></div><p>正在載入班級與專科教室資料...</p></div>
            </div>
        );
    }

    return (
        <div className="class-schedule-container">
            <header className="header-section">
                <h2 className="page-title">{viewMode === 'class' ? '班級課表查詢' : '專科教室課表查詢'}</h2>
                <div className="filter-tabs">
                    <button className={`tab-btn ${viewMode === 'class' ? 'active' : ''}`} onClick={() => setViewMode('class')}>🏫 班級課表</button>
                    <button className={`tab-btn ${viewMode === 'room' ? 'active' : ''}`} onClick={() => setViewMode('room')}>🎨 專科教室</button>
                </div>
            </header>

            <div className="filter-panel class-picker">
                <div className="class-picker__search">
                    <div className="input-wrapper">
                        <span className="search-icon">🔍</span>
                        <input
                            type="text"
                            aria-label={viewMode === 'class' ? '搜尋班級' : '搜尋教室'}
                            placeholder={viewMode === 'class' ? '搜尋班級，例如：5年5、五年' : '搜尋教室，例如：電腦、自然'}
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            className="search-input"
                        />
                    </div>
                </div>

                {viewMode === 'class' && (
                    <div className="grade-chips" role="group" aria-label="選擇年級">
                        <button className={`grade-chip ${selectedGrade === 'all' ? 'active' : ''}`} aria-pressed={selectedGrade === 'all'} onClick={() => setSelectedGrade('all')}>全部</button>
                        {[1, 2, 3, 4, 5, 6].map(g => (
                            <button key={g} className={`grade-chip ${selectedGrade === g.toString() ? 'active' : ''}`} aria-pressed={selectedGrade === g.toString()} onClick={() => setSelectedGrade(g.toString())}>{g}年級</button>
                        ))}
                    </div>
                )}

                <div className="class-picker__groups">
                    {optionGroups.length === 0 && (
                        <p className="class-picker__empty">找不到符合「{searchQuery}」的{viewMode === 'class' ? '班級' : '教室'}</p>
                    )}
                    {optionGroups.map(group => (
                        <div key={group.key} className="class-picker__group">
                            {group.label && optionGroups.length > 1 && <span className="class-picker__label">{group.label}</span>}
                            <div className="class-picker__items" role="group" aria-label={group.label || '選擇教室'}>
                                {group.items.map(opt => {
                                    const active = opt.id === selectedId;
                                    if (viewMode === 'class') {
                                        return (
                                            <button key={opt.id} className={`class-chip ${active ? 'active' : ''}`} aria-pressed={active} onClick={() => pickItem(opt.id)}>
                                                {opt.name}
                                            </button>
                                        );
                                    }
                                    const { main, code } = splitRoomName(opt.name);
                                    return (
                                        <button key={opt.id} className={`class-chip class-chip--room ${active ? 'active' : ''}`} aria-pressed={active} onClick={() => pickItem(opt.id)}>
                                            <span>{main}</span>
                                            {code && <small>{code}</small>}
                                        </button>
                                    );
                                })}
                            </div>
                        </div>
                    ))}
                </div>
            </div>

            {selectedId ? (
                <div className="schedule-card" ref={scheduleRef}>
                    <div className="schedule-card__head">
                        <h3 className="schedule-card__title">
                            {viewMode === 'class' ? '🏫' : '🎨'} {selectedItem?.name || selectedId}
                            {homeroomName && <span className="schedule-card__sub">導師：{homeroomName}</span>}
                        </h3>
                        {viewMode === 'class' && isEditor && (
                            <div className="edit-controls">
                                {!isEditing ? (
                                    <button className="btn btn-outline" onClick={() => setIsEditing(true)}>✍️ 進入調整模式</button>
                                ) : (
                                    <div className="btn-group">
                                        <button className="btn btn-primary" onClick={handleSave} disabled={saveLoading}>
                                            {saveLoading ? '儲存中...' : '💾 儲存修改'}
                                        </button>
                                        <button className="btn btn-outline" onClick={handleCancel}>取消</button>
                                    </div>
                                )}
                            </div>
                        )}
                    </div>
                    {isEditing && (
                        <div className="edit-banner">
                            <small>💡 提示：按住並拖曳方塊即可調課。{role === 'editor' && '您僅能調整彈性、校本等非核心學科。'}</small>
                        </div>
                    )}
                    <ScheduleGrid
                        schedule={scheduleData}
                        type={viewMode}
                        editable={isEditing}
                        onMove={handleMove}
                        canDrag={role === 'admin' ? null : checkCanDragForIndex}
                    />
                </div>
            ) : (
                <div className="loading-state" style={{ background: 'rgba(255,255,255,0.5)', borderRadius: '24px', border: '2px dashed #cbd5e0' }}>
                    <p>👆 點上方的{viewMode === 'class' ? '班級' : '教室'}按鈕，就會顯示課表</p>
                </div>
            )}
        </div>
    );
}

export default ClassSchedule;
