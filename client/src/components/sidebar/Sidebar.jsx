import { useState, useRef, useEffect } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import { useNavigate, useLocation } from 'react-router-dom';
import {
  MessageSquarePlus, Pin, PinOff, Trash2, Pencil,
  ChevronLeft, ChevronRight, Settings, LogOut, User,
  MessageCircle, Utensils, BarChart3, Receipt, Coffee
} from 'lucide-react';
import {
  fetchSessions, addSession, removeSession, editSession,
  setCurrentSession
} from '../../store/sessionsSlice.js';
import { clearMessages } from '../../store/chatSlice.js';
import { logout } from '../../store/authSlice.js';
import './Sidebar.css';

function SessionItem({ session, isActive, collapsed, onSelect, onRename, onDelete, onTogglePin }) {
  const [showMenu, setShowMenu] = useState(false);
  const [isRenaming, setIsRenaming] = useState(false);
  const [renameValue, setRenameValue] = useState(session.title);
  const inputRef = useRef(null);
  const menuRef = useRef(null);
  const timeoutRef = useRef(null);

  useEffect(() => {
    if (isRenaming && inputRef.current) {
      inputRef.current.focus();
      inputRef.current.select();
    }
  }, [isRenaming]);

  useEffect(() => {
    return () => { if (timeoutRef.current) clearTimeout(timeoutRef.current); };
  }, []);

  const handleMouseEnter = () => {
    if (collapsed) {
      timeoutRef.current = setTimeout(() => setShowMenu(true), 400);
    }
  };

  const handleMouseLeave = () => {
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    setShowMenu(false);
  };

  const handleRenameSubmit = () => {
    const val = renameValue.trim();
    if (val && val !== session.title) {
      onRename(session._id, val.substring(0, 50));
    }
    setIsRenaming(false);
  };

  const formatTime = (dateStr) => {
    const d = new Date(dateStr);
    const now = new Date();
    const diff = now - d;
    if (diff < 60000) return '刚刚';
    if (diff < 3600000) return `${Math.floor(diff / 60000)}分钟前`;
    if (diff < 86400000) return `${Math.floor(diff / 3600000)}小时前`;
    if (diff < 604800000) return `${Math.floor(diff / 86400000)}天前`;
    return d.toLocaleDateString('zh-CN', { month: 'short', day: 'numeric' });
  };

  if (collapsed) {
    return (
      <div
        className={`session-item session-item--collapsed ${isActive ? 'session-item--active' : ''}`}
        onClick={() => onSelect(session._id)}
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave}
        title={session.title}
      >
        <div className="session-item-collapsed-icon">
          <MessageSquarePlus size={18} />
        </div>

        {showMenu && (
          <div className="session-preview-popup" ref={menuRef}>
            <div className="session-preview-header">
              <span className="session-preview-title">{session.title}</span>
              {session.pinned && <Pin size={11} className="session-preview-pin" />}
            </div>
            <span className="session-preview-time">{formatTime(session.updatedAt)}</span>
          </div>
        )}
      </div>
    );
  }

  return (
    <div
      className={`session-item ${session.pinned ? 'session-item--pinned' : ''} ${isActive ? 'session-item--active' : ''}`}
      onClick={() => onSelect(session._id)}
      onContextMenu={(e) => { e.preventDefault(); setShowMenu(!showMenu); }}
    >
      <div className="session-item-main">
        <MessageSquarePlus size={16} className="session-item-icon" />

        {isRenaming ? (
          <input
            ref={inputRef}
            className="session-item-rename-input"
            value={renameValue}
            onChange={(e) => setRenameValue(e.target.value)}
            onBlur={handleRenameSubmit}
            onKeyDown={(e) => {
              if (e.key === 'Enter') handleRenameSubmit();
              if (e.key === 'Escape') setIsRenaming(false);
            }}
            onClick={(e) => e.stopPropagation()}
            maxLength={50}
          />
        ) : (
          <div className="session-item-content">
            <span className="session-item-title">{session.title}</span>
            <span className="session-item-time">{formatTime(session.updatedAt)}</span>
          </div>
        )}
      </div>

      <div className="session-item-meta">
        {session.pinned && <Pin size={12} className="session-item-pin-icon" />}

        <div className={`session-item-menu ${showMenu ? 'session-item-menu--visible' : ''}`}>
          <button
            className="session-item-menu-btn"
            onClick={(e) => { e.stopPropagation(); setShowMenu(!showMenu); }}
          >
            <svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor">
              <circle cx="3" cy="8" r="1.5" /><circle cx="8" cy="8" r="1.5" /><circle cx="13" cy="8" r="1.5" />
            </svg>
          </button>

          {showMenu && (
            <div className="session-item-dropdown" onClick={(e) => e.stopPropagation()}>
              <button className="dropdown-item" onClick={() => { onTogglePin(session._id, !session.pinned); setShowMenu(false); }}>
                {session.pinned ? <><PinOff size={14} /> 取消置顶</> : <><Pin size={14} /> 置顶</>}
              </button>
              <button className="dropdown-item" onClick={() => { setIsRenaming(true); setShowMenu(false); }}>
                <Pencil size={14} /> 重命名
              </button>
              <button className="dropdown-item dropdown-item--danger" onClick={() => { onDelete(session._id); setShowMenu(false); }}>
                <Trash2 size={14} /> 删除
              </button>
            </div>
          )}
        </div>
      </div>

      {showMenu && <div className="session-item-backdrop" onClick={() => setShowMenu(false)} />}
    </div>
  );
}

function Sidebar({ collapsed, onToggleCollapse }) {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const location = useLocation();
  const { list: sessions, currentId, isLoading } = useSelector((s) => s.sessions);
  const { token, user } = useSelector((s) => s.auth);

  const isChatPage = location.pathname === '/';
  const isDietLogPage = location.pathname === '/diet-log';
  const isReportPage = location.pathname === '/report';
  const isMealParsePage = location.pathname === '/meal-parse';
  const isRecipePage = location.pathname === '/recipe-generator';

  useEffect(() => {
    if (token) dispatch(fetchSessions(token));
  }, [token, dispatch]);

  const handleNewChat = async () => {
    dispatch(clearMessages());
    if (token) {
      try {
        await dispatch(addSession({ token, title: '新对话' })).unwrap();
      } catch {
        const tempId = `temp_${Date.now()}`;
        dispatch(setCurrentSession(tempId));
      }
    } else {
      dispatch(setCurrentSession(null));
    }
  };

  const handleSelectSession = (id) => {
    dispatch(setCurrentSession(id));
    if (location.pathname !== '/') {
      navigate('/');
    }
  };

  const handleRename = (id, title) => {
    dispatch(editSession({ token, sessionId: id, data: { title } }));
  };

  const handleDelete = (id) => {
    dispatch(removeSession({ token, sessionId: id }));
  };

  const handleTogglePin = (id, pinned) => {
    dispatch(editSession({ token, sessionId: id, data: { pinned } }));
  };

  const handleLogout = () => {
    dispatch(logout());
  };

  const sortedList = [...sessions].sort((a, b) => {
    if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
    return new Date(b.updatedAt) - new Date(a.updatedAt);
  });

  const pinnedList = sortedList.filter(s => s.pinned);
  const unpinnedList = sortedList.filter(s => !s.pinned);

  return (
    <>
      {!collapsed && <div className="sidebar-backdrop" onClick={onToggleCollapse} />}

      <aside className={`sidebar ${collapsed ? 'sidebar--collapsed' : ''}`}>
        {/* 头部 */}
        <div className="sidebar-header">
          {!collapsed && (
            <div className="sidebar-brand">
              <div className="sidebar-logo">
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M18 8h1a4 4 0 0 1 0 8h-1" /><path d="M2 8h16v9a4 4 0 0 1-4 4H6a4 4 0 0 1-4-4V8z" /><line x1="6" y1="1" x2="6" y2="4" /><line x1="10" y1="1" x2="10" y2="4" /><line x1="14" y1="1" x2="14" y2="4" />
                </svg>
              </div>
              <span className="sidebar-brand-text">健康饮食助手</span>
            </div>
          )}
          <button
            className="sidebar-toggle-btn"
            onClick={onToggleCollapse}
            title={collapsed ? '展开侧边栏' : '收起侧边栏'}
          >
            {collapsed ? <ChevronRight size={18} /> : <ChevronLeft size={18} />}
          </button>
        </div>

        {/* 页面导航 */}
        <div className="sidebar-nav">
          {!collapsed && <div className="sidebar-nav-label">功能</div>}
          <button
            className={`sidebar-nav-item ${isChatPage ? 'sidebar-nav-item--active' : ''}`}
            onClick={() => navigate('/')}
            title="AI 对话"
          >
            <MessageCircle size={18} />
            {!collapsed && <span>AI 对话</span>}
          </button>
          <button
            className={`sidebar-nav-item ${isDietLogPage ? 'sidebar-nav-item--active' : ''}`}
            onClick={() => navigate('/diet-log')}
            title="饮食记录"
          >
            <Utensils size={18} />
            {!collapsed && <span>饮食记录</span>}
          </button>
          <button
            className={`sidebar-nav-item ${isReportPage ? 'sidebar-nav-item--active' : ''}`}
            onClick={() => navigate('/report')}
            title="营养报告"
          >
            <BarChart3 size={18} />
            {!collapsed && <span>营养报告</span>}
          </button>
          <button
            className={`sidebar-nav-item ${isMealParsePage ? 'sidebar-nav-item--active' : ''}`}
            onClick={() => navigate('/meal-parse')}
            title="外卖解析"
          >
            <Receipt size={18} />
            {!collapsed && <span>外卖解析</span>}
          </button>
          <button
            className={`sidebar-nav-item ${isRecipePage ? 'sidebar-nav-item--active' : ''}`}
            onClick={() => navigate('/recipe-generator')}
            title="食谱生成"
          >
            <Coffee size={18} />
            {!collapsed && <span>食谱生成</span>}
          </button>
        </div>

        {/* 新建对话按钮 */}
        <div className="sidebar-new-chat">
          <button
            className={`btn-new-session ${collapsed ? 'btn-new-session--compact' : ''}`}
            onClick={handleNewChat}
            title="新建对话"
          >
            <MessageSquarePlus size={18} />
            {!collapsed && <span>新建对话</span>}
          </button>
        </div>

        {/* 会话列表 */}
        <div className="sidebar-sessions">
          {!collapsed && pinnedList.length > 0 && (
            <div className="sessions-section">
              <div className="sessions-section-label">置顶</div>
              {pinnedList.map((s) => (
                <SessionItem
                  key={s._id}
                  session={s}
                  isActive={currentId === s._id}
                  collapsed={collapsed}
                  onSelect={handleSelectSession}
                  onRename={handleRename}
                  onDelete={handleDelete}
                  onTogglePin={handleTogglePin}
                />
              ))}
            </div>
          )}

          {!collapsed && unpinnedList.length > 0 && pinnedList.length > 0 && (
            <div className="sessions-section">
              <div className="sessions-section-label">最近对话</div>
            </div>
          )}

          <div className="sessions-list">
            {collapsed
              ? sortedList.map((s) => (
                  <SessionItem
                    key={s._id}
                    session={s}
                    isActive={currentId === s._id}
                    collapsed={collapsed}
                    onSelect={handleSelectSession}
                    onRename={handleRename}
                    onDelete={handleDelete}
                    onTogglePin={handleTogglePin}
                  />
                ))
              : unpinnedList.map((s) => (
                  <SessionItem
                    key={s._id}
                    session={s}
                    isActive={currentId === s._id}
                    collapsed={collapsed}
                    onSelect={handleSelectSession}
                    onRename={handleRename}
                    onDelete={handleDelete}
                    onTogglePin={handleTogglePin}
                  />
                ))}
          </div>

          {!collapsed && sortedList.length === 0 && !isLoading && (
            <div className="sidebar-empty">
              <MessageSquarePlus size={24} className="sidebar-empty-icon" />
              <p className="sidebar-empty-text">暂无对话</p>
              <p className="sidebar-empty-hint">点击上方按钮开始新对话</p>
            </div>
          )}
        </div>

        {/* 底部用户区域 */}
        <div className="sidebar-footer">
          <div className={`sidebar-user ${collapsed ? 'sidebar-user--compact' : ''}`}>
            <div className="sidebar-user-avatar">
              {user?.avatar ? (
                <img src={user.avatar} alt="" className="sidebar-user-avatar-img" />
              ) : (
                <User size={18} />
              )}
            </div>
            {!collapsed && (
              <div className="sidebar-user-info">
                <span className="sidebar-user-name">{user?.nickname || user?.username || '用户'}</span>
              </div>
            )}
          </div>

          {!collapsed && (
            <div className="sidebar-footer-actions">
              <button className="sidebar-footer-btn" title="个人中心" onClick={() => navigate('/profile')}>
                <Settings size={16} />
              </button>
              <button className="sidebar-footer-btn" title="退出登录" onClick={handleLogout}>
                <LogOut size={16} />
              </button>
            </div>
          )}
        </div>
      </aside>
    </>
  );
}

export default Sidebar;
