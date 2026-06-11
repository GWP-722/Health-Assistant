import { useState, useMemo } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import './MonthlyCalendarPopup.css';

const WEEKDAYS = ['日', '一', '二', '三', '四', '五', '六'];

const MONTH_NAMES = [
  '1月', '2月', '3月', '4月', '5月', '6月',
  '7月', '8月', '9月', '10月', '11月', '12月'
];

/**
 * 整月日历弹出面板
 * 使用原生 JS 实现，不引入新依赖
 *
 * @param {string}   selectedDate  当前选中的日期 YYYY-MM-DD
 * @param {string[]} hasRecordDates 有饮食记录的日期数组
 * @param {Function} onSelectDate  选中日期回调
 * @param {Function} onClose       关闭面板回调
 * @param {Function} onMonthChange 切换月份回调 (year, monthIndex) => void
 */
function MonthlyCalendarPopup({ selectedDate, hasRecordDates, onSelectDate, onClose, onMonthChange }) {
  const today = useMemo(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }, []);

  const [viewYear, setViewYear] = useState(() => {
    if (selectedDate) return parseInt(selectedDate.split('-')[0]);
    return new Date().getFullYear();
  });
  const [viewMonth, setViewMonth] = useState(() => {
    if (selectedDate) return parseInt(selectedDate.split('-')[1]) - 1;
    return new Date().getMonth();
  });

  const recordSet = useMemo(() => new Set(hasRecordDates || []), [hasRecordDates]);

  // 构建月历数据（二维数组，每行7天）
  const calendarGrid = useMemo(() => {
    const firstDay = new Date(viewYear, viewMonth, 1).getDay();
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const daysInPrevMonth = new Date(viewYear, viewMonth, 0).getDate();

    const grid = [];
    const totalCells = 42; // 6行 * 7天

    for (let i = 0; i < totalCells; i++) {
      let dateStr;
      let isCurrentMonth;

      if (i < firstDay) {
        // 上月日期
        const day = daysInPrevMonth - firstDay + i + 1;
        const prevMonth = viewMonth === 0 ? 11 : viewMonth - 1;
        const prevYear = viewMonth === 0 ? viewYear - 1 : viewYear;
        dateStr = `${prevYear}-${String(prevMonth + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
        isCurrentMonth = false;
      } else if (i - firstDay >= daysInMonth) {
        // 下月日期
        const day = i - firstDay - daysInMonth + 1;
        const nextMonth = viewMonth === 11 ? 0 : viewMonth + 1;
        const nextYear = viewMonth === 11 ? viewYear + 1 : viewYear;
        dateStr = `${nextYear}-${String(nextMonth + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
        isCurrentMonth = false;
      } else {
        // 当前月日期
        const day = i - firstDay + 1;
        dateStr = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
        isCurrentMonth = true;
      }

      grid.push({
        dateStr,
        day: parseInt(dateStr.split('-')[2]),
        isCurrentMonth,
        isToday: dateStr === today,
        isSelected: dateStr === selectedDate,
        hasRecord: recordSet.has(dateStr),
        isFuture: dateStr > today,
      });
    }

    // 转换为6行7列的二维数组
    const rows = [];
    for (let r = 0; r < 6; r++) {
      rows.push(grid.slice(r * 7, (r + 1) * 7));
    }
    return rows;
  }, [viewYear, viewMonth, today, selectedDate, recordSet]);

  const goPrevMonth = () => {
    let newYear = viewYear;
    let newMonth = viewMonth;
    if (viewMonth === 0) {
      newYear = viewYear - 1;
      newMonth = 11;
    } else {
      newMonth = viewMonth - 1;
    }
    setViewYear(newYear);
    setViewMonth(newMonth);
    if (onMonthChange) {
      onMonthChange(newYear, newMonth);
    }
  };

  const goNextMonth = () => {
    let newYear = viewYear;
    let newMonth = viewMonth;
    if (viewMonth === 11) {
      newYear = viewYear + 1;
      newMonth = 0;
    } else {
      newMonth = viewMonth + 1;
    }
    setViewYear(newYear);
    setViewMonth(newMonth);
    if (onMonthChange) {
      onMonthChange(newYear, newMonth);
    }
  };

  const handleDateClick = (dateStr) => {
    if (!dateStr) return;
    onSelectDate(dateStr);
    onClose();
  };

  return (
    <div className="calendar-backdrop" onClick={onClose}>
      <div className="calendar-popup" onClick={e => e.stopPropagation()}>
        {/* 头部：月/年 + 切换按钮 */}
        <div className="calendar-popup-header">
          <button className="calendar-nav-btn" onClick={goPrevMonth}>
            <ChevronLeft size={16} />
          </button>
          <span className="calendar-popup-month">
            {viewYear}年 {MONTH_NAMES[viewMonth]}
          </span>
          <button className="calendar-nav-btn" onClick={goNextMonth}>
            <ChevronRight size={16} />
          </button>
        </div>

        {/* 星期标题 */}
        <div className="calendar-weekdays">
          {WEEKDAYS.map(w => (
            <div key={w} className="calendar-weekday">{w}</div>
          ))}
        </div>

        {/* 日期网格 */}
        <div className="calendar-grid">
          {calendarGrid.map((row, rowIdx) => (
            <div key={rowIdx} className="calendar-row">
              {row.map((cell, cellIdx) => (
                <button
                  key={cellIdx}
                  className={`calendar-day
                    ${!cell.isCurrentMonth ? 'calendar-day--other-month' : ''}
                    ${cell.isToday ? 'calendar-day--today' : ''}
                    ${cell.isSelected ? 'calendar-day--selected' : ''}
                    ${cell.hasRecord ? 'calendar-day--has-record' : ''}
                    ${cell.isFuture ? 'calendar-day--future' : ''}
                  `}
                  onClick={() => handleDateClick(cell.dateStr)}
                  disabled={cell.isFuture}
                >
                  <span className="calendar-day-num">{cell.day}</span>
                </button>
              ))}
            </div>
          ))}
        </div>

        {/* 底部图例 */}
        <div className="calendar-legend">
          <span className="calendar-legend-item">
            <span className="calendar-legend-dot" style={{ background: '#4CAF50' }} />
            当日
          </span>
          <span className="calendar-legend-item">
            <span className="calendar-legend-dot" style={{ background: '#d1fae5' }} />
            有记录
          </span>
        </div>
      </div>
    </div>
  );
}

export default MonthlyCalendarPopup;