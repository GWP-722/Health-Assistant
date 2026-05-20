import { useState, useEffect, useCallback } from 'react';
import { Outlet } from 'react-router-dom';
import Sidebar from '../sidebar/Sidebar.jsx';
import './MainLayout.css';

/**
 * 全局主布局组件（全新重构版）
 *
 * 布局结构：
 * ┌──────────┬──────────────────────────────────┐
 * │ Sidebar  │  主内容区域 (Outlet)               │
 * │ 260/60px │  ← 对话核心区域                    │
 * └──────────┴──────────────────────────────────┘
 */
function MainLayout() {
  const [collapsed, setCollapsed] = useState(() => {
    return window.innerWidth < 1024;
  });

  useEffect(() => {
    const handleResize = () => {
      if (window.innerWidth < 1024 && !collapsed) {
        setCollapsed(true);
      }
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [collapsed]);

  const toggleCollapse = useCallback(() => {
    setCollapsed(prev => !prev);
  }, []);

  return (
    <div className="main-layout">
      <Sidebar collapsed={collapsed} onToggleCollapse={toggleCollapse} />

      <main className="main-content">
        <Outlet context={{ sidebarCollapsed: collapsed }} />
      </main>
    </div>
  );
}

export default MainLayout;
