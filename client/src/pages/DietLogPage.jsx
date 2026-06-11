import { useState, useEffect, useCallback } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import { Plus, Trash2, Calendar, Sun, Sunrise, Sunset, Apple, Flame, Utensils, MessageCircle, Pencil } from 'lucide-react';
import { getDietLogs, createDietLog, deleteDietLog, updateDietLog } from '../services/dietLogService.js';
import { setCurrentSession } from '../store/sessionsSlice.js';
import DietLogForm from '../components/diet/DietLogForm.jsx';
import MonthlyCalendarPopup from '../components/MonthlyCalendarPopup.jsx';
import './DietLogPage.css';

function getTodayStr() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function fmtDateObj(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

const MEAL_ICONS = {
  '早餐': Sunrise,
  '午餐': Sun,
  '晚餐': Sunset,
  '加餐': Apple,
};

const MEAL_COLORS = {
  '早餐': '#FF9800',
  '午餐': '#FFB300',
  '晚餐': '#AB47BC',
  '加餐': '#66BB6A',
};

function DietLogPage() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { token } = useSelector(s => s.auth);
  const [selectedDate, setSelectedDate] = useState(getTodayStr());
  const [logs, setLogs] = useState([]);
  const [stats, setStats] = useState({ totalCalories: 0, mealStats: {} });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [showCalendar, setShowCalendar] = useState(false);
  const [recordDates, setRecordDates] = useState([]);
  const [editingLog, setEditingLog] = useState(null);
  const [editForm, setEditForm] = useState({ mealDate: '', mealType: '早餐', foodName: '', calories: '' });
  const [savingEdit, setSavingEdit] = useState(false);
  const [calendarLoaded, setCalendarLoaded] = useState(false);

  const loadCalendarDates = useCallback(async (year, month) => {
    if (!token) return;
    try {
      const res = await fetch(
        `${import.meta.env.VITE_API_BASE_URL || '/api'}/diet-logs/calendar?year=${year}&month=${month}`,
        { headers: { 'Authorization': `Bearer ${token}` } }
      );
      const data = await res.json();
      if (data.success) {
        setRecordDates(data.data.dates || []);
        setCalendarLoaded(true);
      }
    } catch { /* 加载失败不阻塞 */ }
  }, [token]);

  const refreshCalendarDates = useCallback(() => {
    const d = new Date(selectedDate);
    loadCalendarDates(d.getFullYear(), d.getMonth() + 1);
  }, [selectedDate, loadCalendarDates]);

  useEffect(() => {
    if (token) {
      const d = new Date(selectedDate);
      loadCalendarDates(d.getFullYear(), d.getMonth() + 1);
    }
  }, [token]); // 页面初始化时预加载

  useEffect(() => {
    if (token && selectedDate) {
      const [y, m] = selectedDate.split('-').map(Number);
      loadCalendarDates(y, m);
    }
  }, [selectedDate]); // 切换月份时更新日历数据

  const loadData = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      const result = await getDietLogs(token, selectedDate);
      setLogs(result.logs || []);
      setStats(result.stats || { totalCalories: 0, mealStats: {} });
    } catch (err) {
      setError(err.message || '加载失败');
    } finally {
      setLoading(false);
    }
  }, [token, selectedDate]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleCreate = async (formData) => {
    try {
      await createDietLog(token, formData);
      setShowForm(false);
      await loadData();
      refreshCalendarDates();
    } catch (err) {
      setError(err.message || '创建失败');
    }
  };

  const handleDelete = async (id) => {
    if (!confirm('确定删除这条饮食记录吗？')) return;
    try {
      await deleteDietLog(token, id);
      await loadData();
      refreshCalendarDates();
    } catch (err) {
      setError(err.message || '删除失败');
    }
  };

  const handleEdit = (log) => {
    setEditingLog(log);
    setEditForm({
      mealDate: log.mealDate || selectedDate,
      mealType: log.mealType || '早餐',
      foodName: log.foodName || '',
      calories: String(log.calories || ''),
    });
  };

  const handleUpdate = async (e) => {
    e.preventDefault();
    if (!editForm.foodName.trim() || !editForm.calories || Number(editForm.calories) <= 0) return;

    setSavingEdit(true);
    try {
      await updateDietLog(token, editingLog._id || editingLog.id, {
        mealDate: editForm.mealDate,
        mealType: editForm.mealType,
        foodName: editForm.foodName.trim(),
        calories: Math.round(Number(editForm.calories)),
      });
      setEditingLog(null);
      await loadData();
      refreshCalendarDates();
    } catch (err) {
      alert('修改失败：' + (err.message || '请稍后重试'));
    } finally {
      setSavingEdit(false);
    }
  };

  const goToChat = (sessionId) => {
    if (sessionId) {
      dispatch(setCurrentSession(sessionId));
    }
    navigate('/');
  };

  // 打开日历面板，加载当月有记录的日期
  const handleOpenCalendar = async () => {
    setShowCalendar(true);
    refreshCalendarDates();
  };

  const handlePrevDay = () => {
    const [y, m, d] = selectedDate.split('-').map(Number);
    const dt = new Date(y, m - 1, d);
    dt.setDate(dt.getDate() - 1);
    setSelectedDate(fmtDateObj(dt));
  };

  const handleNextDay = () => {
    const [y, m, d] = selectedDate.split('-').map(Number);
    const dt = new Date(y, m - 1, d);
    dt.setDate(dt.getDate() + 1);
    const next = fmtDateObj(dt);
    if (next <= getTodayStr()) {
      setSelectedDate(next);
    }
  };

  const formattedDate = new Date(selectedDate + 'T00:00:00').toLocaleDateString('zh-CN', {
    year: 'numeric', month: 'long', day: 'numeric', weekday: 'short',
  });

  const isToday = selectedDate === getTodayStr();

  return (
    <div className="diet-log-page">
      <div className="diet-log-header">
        <div className="diet-log-date-nav">
          <button className="diet-log-date-btn" title="月历视图" onClick={handleOpenCalendar}>
            <Calendar size={18} />
          </button>

          <button className="diet-log-date-btn" onClick={handlePrevDay}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="15 18 9 12 15 6" />
            </svg>
          </button>

          <div className="diet-log-date-display">
            <input
              type="date"
              className="diet-log-date-input"
              value={selectedDate}
              max={getTodayStr()}
              onChange={e => setSelectedDate(e.target.value)}
            />
            <span className="diet-log-date-text">{formattedDate}</span>
            {isToday && <span className="diet-log-today-badge">今天</span>}
          </div>

          <button
            className="diet-log-date-btn"
            onClick={handleNextDay}
            disabled={isToday}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="9 18 15 12 9 6" />
            </svg>
          </button>
        </div>

        <button className="diet-log-add-btn" onClick={() => setShowForm(true)}>
          <Plus size={18} />
          <span>新增记录</span>
        </button>
      </div>

      <div className="diet-log-stats">
        <div className="diet-stat-card diet-stat-card--total">
          <div className="diet-stat-icon-wrap diet-stat-icon-wrap--total">
            <Flame size={20} />
          </div>
          <div className="diet-stat-info">
            <span className="diet-stat-value">{stats.totalCalories}</span>
            <span className="diet-stat-label">总热量 (kcal)</span>
          </div>
        </div>

        {['早餐', '午餐', '晚餐', '加餐'].map(type => {
          const Icon = MEAL_ICONS[type];
          return (
            <div key={type} className="diet-stat-card">
              <div className="diet-stat-icon-wrap" style={{ background: `${MEAL_COLORS[type]}18`, color: MEAL_COLORS[type] }}>
                {Icon && <Icon size={16} />}
              </div>
              <div className="diet-stat-info">
                <span className="diet-stat-value diet-stat-value--small">
                  {stats.mealStats?.[type] || 0}
                </span>
                <span className="diet-stat-label">{type}</span>
              </div>
            </div>
          );
        })}
      </div>

      <div className="diet-log-list-section">
        {loading && (
          <div className="diet-log-loading">加载中...</div>
        )}

        {error && (
          <div className="diet-log-error">{error}</div>
        )}

        {!loading && !error && logs.length === 0 && (
          <div className="diet-log-empty">
            <Utensils size={36} className="diet-log-empty-icon" />
            <p className="diet-log-empty-title">暂无饮食记录</p>
            <p className="diet-log-empty-hint">点击右上角"新增记录"添加今天的饮食</p>
          </div>
        )}

        {!loading && logs.length > 0 && (
          <div className="diet-log-list">
            {logs.map(log => {
              const TypeIcon = MEAL_ICONS[log.mealType] || Apple;
              return (
                <div key={log._id || log.id} className="diet-log-item">
                  <div className="diet-log-item-left">
                    <div
                      className="diet-log-item-meal-icon"
                      style={{ background: `${MEAL_COLORS[log.mealType]}18`, color: MEAL_COLORS[log.mealType] }}
                    >
                      <TypeIcon size={16} />
                    </div>
                    <div className="diet-log-item-info">
                      <span className="diet-log-item-name">{log.foodName}</span>
                      <div className="diet-log-item-meta">
                        <span
                          className="diet-log-item-meal-tag"
                          style={{ color: MEAL_COLORS[log.mealType] }}
                        >
                          {log.mealType}
                        </span>
                        {log.protein > 0 && <span className="diet-log-item-macro">蛋白质 {log.protein}g</span>}
                        {log.carbs > 0 && <span className="diet-log-item-macro">碳水 {log.carbs}g</span>}
                        {log.fat > 0 && <span className="diet-log-item-macro">脂肪 {log.fat}g</span>}
                        {log.notes && <span className="diet-log-item-note">{log.notes}</span>}
                      </div>
                    </div>
                  </div>

                  <div className="diet-log-item-right">
                    <span className="diet-log-item-calories">{log.calories} kcal</span>
                    {log.sessionId && (
                      <button
                        className="diet-log-item-chat-btn"
                        onClick={() => goToChat(log.sessionId)}
                        title="查看当时对话"
                      >
                        <MessageCircle size={15} />
                      </button>
                    )}
                    <button
                      className="diet-log-item-edit"
                      onClick={() => handleEdit(log)}
                      title="编辑记录"
                    >
                      <Pencil size={15} />
                    </button>
                    <button
                      className="diet-log-item-delete"
                      onClick={() => handleDelete(log._id || log.id)}
                      title="删除记录"
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {showForm && (
        <DietLogForm
          date={selectedDate}
          onSubmit={handleCreate}
          onClose={() => setShowForm(false)}
        />
      )}

      {showCalendar && (
        <MonthlyCalendarPopup
          selectedDate={selectedDate}
          hasRecordDates={recordDates}
          onSelectDate={setSelectedDate}
          onClose={() => setShowCalendar(false)}
          onMonthChange={(year, monthIndex) => loadCalendarDates(year, monthIndex + 1)}
        />
      )}

      {editingLog && (
        <div className="diet-form-overlay" onClick={() => setEditingLog(null)}>
          <form className="diet-form" onClick={e => e.stopPropagation()} onSubmit={handleUpdate}>
            <div className="diet-form-header">
              <div className="diet-form-header-left">
                <Pencil size={20} />
                <h3>编辑饮食记录</h3>
              </div>
              <button type="button" className="diet-form-close" onClick={() => setEditingLog(null)}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
              </button>
            </div>

            <div className="diet-form-body">
              <div className="diet-form-row diet-form-row--split">
                <div className="diet-form-group">
                  <label className="diet-form-label">日期</label>
                  <input
                    type="date"
                    className="diet-form-input"
                    value={editForm.mealDate}
                    max={getTodayStr()}
                    onChange={e => setEditForm(p => ({ ...p, mealDate: e.target.value }))}
                    required
                  />
                </div>
                <div className="diet-form-group">
                  <label className="diet-form-label">餐次</label>
                  <select
                    className="diet-form-input"
                    value={editForm.mealType}
                    onChange={e => setEditForm(p => ({ ...p, mealType: e.target.value }))}
                    required
                  >
                    <option value="早餐">🌅 早餐</option>
                    <option value="午餐">☀️ 午餐</option>
                    <option value="晚餐">🌙 晚餐</option>
                    <option value="加餐">🍎 加餐</option>
                  </select>
                </div>
              </div>

              <div className="diet-form-group">
                <label className="diet-form-label">食物名称 <span className="diet-form-required">*</span></label>
                <input
                  type="text"
                  className="diet-form-input"
                  value={editForm.foodName}
                  onChange={e => setEditForm(p => ({ ...p, foodName: e.target.value }))}
                  required
                  maxLength={100}
                />
              </div>

              <div className="diet-form-group">
                <label className="diet-form-label">热量 (kcal) <span className="diet-form-required">*</span></label>
                <input
                  type="number"
                  className="diet-form-input"
                  value={editForm.calories}
                  onChange={e => setEditForm(p => ({ ...p, calories: e.target.value }))}
                  required
                  min="1"
                  step="1"
                />
              </div>
            </div>

            <div className="diet-form-footer">
              <button type="button" className="diet-form-btn diet-form-btn--cancel" onClick={() => setEditingLog(null)}>
                取消
              </button>
              <button
                type="submit"
                className="diet-form-btn diet-form-btn--submit"
                disabled={savingEdit || !editForm.foodName.trim() || !editForm.calories}
              >
                {savingEdit ? '保存中...' : '保存修改'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

export default DietLogPage;
