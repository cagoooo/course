import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { firestoreService } from '../services/firestoreService';
import { useSemester } from '../contexts/SemesterContext';
import { useAuth } from '../contexts/AuthContext';
import './Dashboard.css';

function Dashboard() {
    const { currentSemesterId, currentSemesterName, loading: semesterLoading } = useSemester();
    const { isAdmin } = useAuth();
    const [stats, setStats] = useState({ teachers: 0, classes: 0 });

    useEffect(() => {
        if (!currentSemesterId) return;

        async function fetchInfo() {
            try {
                // Fetch stats for specific semester
                const [te, cl] = await Promise.all([
                    firestoreService.getTeachers(currentSemesterId),
                    firestoreService.getClasses(currentSemesterId)
                ]);
                setStats({ teachers: te.length, classes: cl.length });
            } catch (err) {
                console.error("Failed to fetch dashboard data:", err);
            }
        }
        fetchInfo();
    }, [currentSemesterId]);

    return (
        <div className="dashboard">
            <header className="page-header">
                <h1>👋 歡迎使用 SMES 課表查詢</h1>
                <div className="subtitle">
                    <span>📅 目前學期：{semesterLoading ? '載入中...' : currentSemesterName}</span>
                    <span className="divider">|</span>
                    <span>👥 系統狀態：{stats.teachers} 位教師 / {stats.classes} 個班級</span>
                </div>
            </header>

            <div className="grid-container">
                <Link to="/teacher" className="action-card card-teacher">
                    <div className="icon">👨‍🏫</div>
                    <h3>查詢教師課表</h3>
                    <p>輸入姓名就能找到老師，一週授課的班級與科目一目了然，導師會標示帶的班級。</p>
                    <span className="card-go">前往查詢 →</span>
                </Link>

                <Link to="/class" className="action-card card-class">
                    <div className="icon">🏫</div>
                    <h3>查詢班級課表</h3>
                    <p>點年級、選班級，查看每週課程與授課老師；也能查專科教室的使用時段。</p>
                    <span className="card-go">前往查詢 →</span>
                </Link>

                {isAdmin && (
                    <>
                        <Link to="/auto" className="action-card card-auto">
                            <div className="icon">🤖</div>
                            <h3>AI 自動排課系統</h3>
                            <p>支援 AI 演算法自動排課、衝突檢核與配課權重微調。</p>
                        </Link>

                        <Link to="/auto" className="action-card card-admin">
                            <div className="icon">⚙️</div>
                            <h3>管理與維護</h3>
                            <p>管理教師基本資料、專科教室綁定與科目配課節數。</p>
                        </Link>
                    </>
                )}
            </div>
        </div>
    );
}

export default Dashboard;
