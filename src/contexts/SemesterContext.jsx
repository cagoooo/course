import React, { createContext, useContext, useState, useEffect } from 'react';
import { firestoreService } from '../services/firestoreService';
import { useAuth } from './AuthContext';

const SemesterContext = createContext();

export function useSemester() {
    return useContext(SemesterContext);
}

export function SemesterProvider({ children }) {
    const [allSemesters, setSemesters] = useState([]);
    const [currentSemesterId, setCurrentSemesterId] = useState(null);
    const [loading, setLoading] = useState(true);
    const { isAdmin } = useAuth();

    // 一般使用者只看得到最新學期，避免老師誤切到舊學期；管理員可看全部（查舊資料、建立新學期時複製）
    const semesters = isAdmin ? allSemesters : allSemesters.slice(0, 1);

    // Initial Load
    useEffect(() => {
        loadSemesters();
    }, []);

    // 非管理員目前停在看不到的舊學期（例如瀏覽器記住的 110-1、管理員登出後）時，切回最新學期
    useEffect(() => {
        if (isAdmin || allSemesters.length === 0 || !currentSemesterId) return;
        const latestId = allSemesters[0].id;
        if (currentSemesterId !== latestId) {
            setCurrentSemesterId(latestId);
            try { localStorage.setItem('smes_current_semester', latestId); } catch { /* 無法寫入時仍正常顯示 */ }
        }
    }, [isAdmin, allSemesters, currentSemesterId]);

    const loadSemesters = async () => {
        setLoading(true);
        try {
            const list = await firestoreService.getSemesters();

            // Sort: Newest first (assuming ID format like '110-1', '110-2')
            // Or '111-1' > '110-2'
            list.sort((a, b) => b.id.localeCompare(a.id, undefined, { numeric: true }));

            setSemesters(list);

            // Default selection logic:
            // 1. Try local storage
            // 2. Fallback to latest semester
            // 3. Fallback to '110-1' (default) if list is empty
            const saved = localStorage.getItem('smes_current_semester');
            const found = list.find(s => s.id === saved);
            // 出現比上次看到的還新的學期時，所有人自動切到最新學期一次；之後手動切換仍會被記住
            const latestId = list[0]?.id;
            const lastSeenLatest = localStorage.getItem('smes_latest_semester_seen');
            const hasNewSemester = latestId && lastSeenLatest !== latestId;
            if (latestId) localStorage.setItem('smes_latest_semester_seen', latestId);

            if (found && !hasNewSemester) {
                setCurrentSemesterId(found.id);
            } else if (list.length > 0) {
                const latest = list[0].id;
                setCurrentSemesterId(latest);
                localStorage.setItem('smes_current_semester', latest);
            } else {
                // No semesters exist yet? Create default '110-1' logic could be here,
                // or we just set it and let firestoreService handle "lazy creation on write"
                setCurrentSemesterId('110-1');
            }
        } catch (e) {
            console.error("Failed to load semesters:", e);
            // Fallback safe mode
            setCurrentSemesterId('110-1');
        } finally {
            setLoading(false);
        }
    };

    const changeSemester = (id) => {
        setCurrentSemesterId(id);
        localStorage.setItem('smes_current_semester', id);
        // Page reload might be needed if not all components react to context changes automatically
        // But optimally they should just rely on the context prop.
        // For heavy data pages, we might want to trigger a data refresh event if needed.
    };

    const createSemester = async (newId, name, copyFromId = null) => {
        try {
            setLoading(true);
            await firestoreService.createSemester(newId, name, copyFromId);
            await loadSemesters(); // Reload list
            changeSemester(newId); // Switch to new
            return true;
        } catch (e) {
            console.error(e);
            throw e;
        } finally {
            setLoading(false);
        }
    };

    const currentSemesterName = semesters.find(s => s.id === currentSemesterId)?.name || currentSemesterId;

    const value = {
        semesters,
        currentSemesterId,
        currentSemesterName,
        loading,
        changeSemester,
        createSemester,
        refreshSemesters: loadSemesters
    };

    return (
        <SemesterContext.Provider value={value}>
            {children}
        </SemesterContext.Provider>
    );
}
