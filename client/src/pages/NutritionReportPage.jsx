import { useState, useEffect, useCallback, useRef } from 'react';
import { useSelector } from 'react-redux';
import { RefreshCw, User, Target, Calendar, TrendingUp, TrendingDown, Minus, ChevronLeft, ChevronRight } from 'lucide-react';
import { fetchWeeklyReport, fetchAiEvaluation } from '../services/reportService.js';
import WeeklyTrendChart from '../components/report/WeeklyTrendChart.jsx';
import DietStructureChart from '../components/report/DietStructureChart.jsx';
import NutrientRadarChart from '../components/report/NutrientRadarChart.jsx';
import AIReportPanel from '../components/report/AIReportPanel.jsx';
import ReportExportBar from '../components/report/ReportExportBar.jsx';
import './NutritionReportPage.css';

function ChangeBadge({ value, unit = '', isPercent }) {
  const num = typeof value === 'number' ? value : 0;
  if (num === 0) return <span className="change-badge change-badge--zero"><Minus size={12} /> 持平</span>;
  const up = num > 0;
  const prefix = up ? '+' : '';
  const display = isPercent ? `${prefix}${num}%` : `${prefix}${num}${unit}`;
  return (
    <span className={`change-badge ${up ? 'change-badge--up' : 'change-badge--down'}`}>
      {up ? <TrendingUp size={12} /> : <TrendingDown size={12} />}
      {display}
    </span>
  );
}

export default function NutritionReportPage() {
  const { token, user } = useSelector((s) => s.auth);
  const [reportType, setReportType] = useState('week');
  const [reportData, setReportData] = useState(null);
  const [aiData, setAiData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [aiLoading, setAiLoading] = useState(false);
  const [error, setError] = useState(null);
  const [offset, setOffset] = useState(0);
  const [cacheStatus, setCacheStatus] = useState(null);
  const reportContentRef = useRef(null);

  const loadReport = useCallback(async (forceRefresh = false) => {
    if (!token) return;
    setLoading(true);
    setError(null);
    setCacheStatus(null);
    try {
      const res = await fetchWeeklyReport(reportType, offset, forceRefresh);
      if (res.success) {
        setReportData(res.data);
        setCacheStatus(res.fromCache ? 'cache' : 'fresh');
        setAiData(null);
        if (res.fromCache) {
          fetchAi(res.data);
        } else {
          fetchAi(res.data);
        }
      } else {
        setError(res.message || '加载失败');
      }
    } catch (err) {
      setError(err.response?.data?.message || err.message || '网络错误');
    } finally {
      setLoading(false);
    }
  }, [token, reportType, offset]);

  const fetchAi = useCallback(async (data) => {
    setAiLoading(true);
    try {
      const res = await fetchAiEvaluation(data);
      if (res.success) {
        setAiData(res.data);
      }
    } catch {
      // AI evaluation is optional
    } finally {
      setAiLoading(false);
    }
  }, []);

  useEffect(() => {
    if (token) loadReport();
  }, [token, reportType, offset]);

  const handleTypeChange = (type) => {
    setReportType(type);
    setOffset(0);
  };

  const handlePrev = () => {
    setOffset(o => o - 1);
  };

  const handleNext = () => {
    setOffset(o => o + 1);
  };

  const getExportFileName = () => {
    if (!reportData) return '营养报告';
    const { userInfo, period } = reportData;
    const name = userInfo?.nickname || user?.nickname || user?.username || '用户';
    return `营养报告_${period?.label || ''}_${name}`;
  };

  return (
    <div className="report-page">
      <div className="report-header">
        <div className="report-header-left">
          <h2 className="report-header-title">营养画像报告</h2>
          <div className="report-type-switch">
            <button
              className={`type-btn ${reportType === 'week' ? 'type-btn--active' : ''}`}
              onClick={() => handleTypeChange('week')}
            >
              本周
            </button>
            <button
              className={`type-btn ${reportType === 'month' ? 'type-btn--active' : ''}`}
              onClick={() => handleTypeChange('month')}
            >
              本月
            </button>
          </div>
          <div className="report-period-nav">
            <button className="period-nav-btn" onClick={handlePrev} title={reportType === 'week' ? '上一周' : '上一月'}>
              <ChevronLeft size={16} />
            </button>
            <span className="period-label">{reportData?.period?.label || ''}</span>
            <button className="period-nav-btn" onClick={handleNext} disabled={offset >= 0} title={reportType === 'week' ? '下一周' : '下一月'}>
              <ChevronRight size={16} />
            </button>
          </div>
        </div>
        <div className="report-header-right">
          {cacheStatus && (
            <span className={`cache-status cache-status--${cacheStatus}`}>
              {cacheStatus === 'cache' ? '已缓存' : '已刷新'}
            </span>
          )}
          <button className="refresh-btn" onClick={() => loadReport(true)} disabled={loading}>
            <RefreshCw size={16} className={loading ? 'spin' : ''} />
            {loading ? '加载中...' : '刷新'}
          </button>
        </div>
      </div>

      {error && (
        <div className="report-error">
          <p>{error}</p>
          <button onClick={() => loadReport(true)}>重试</button>
        </div>
      )}

      {loading && !reportData && (
        <div className="report-loading">
          <div className="report-loading-dots"><span /><span /><span /></div>
          <p>正在加载营养数据...</p>
        </div>
      )}

      {reportData && !loading && (
        <>
          <ReportExportBar
            reportRef={reportContentRef}
            fileName={getExportFileName()}
          />

          <div className="report-content" id="nutrition-report-content" ref={reportContentRef}>
            {/* 用户信息卡片 */}
            <div className="report-user-card">
              <div className="report-user-card-inner">
                <div className="report-user-avatar">
                  <User size={28} />
                </div>
                <div className="report-user-info">
                  <h3>{reportData.userInfo?.nickname || user?.nickname || user?.username || '用户'}</h3>
                  <div className="report-user-meta">
                    <span><Target size={14} /> 目标：{reportData.userInfo?.primaryGoal || '未设置'}</span>
                    <span><Calendar size={14} /> {reportData.period?.label}</span>
                  </div>
                </div>
                <div className="report-user-target">
                  <div className="target-value">{reportData.dailyTarget}</div>
                  <div className="target-label">kcal/天</div>
                </div>
              </div>
            </div>

            {/* 关键指标概览 */}
            <div className="report-kpi-grid">
              <div className="kpi-card">
                <div className="kpi-label">日均热量</div>
                <div className="kpi-value">
                  {reportData.summary?.avgDailyCalories || 0}
                  <span className="kpi-unit"> kcal</span>
                </div>
                <ChangeBadge value={reportData.comparison?.avgDailyCalories?.change} unit=" kcal" />
              </div>
              <div className="kpi-card">
                <div className="kpi-label">总摄入</div>
                <div className="kpi-value">
                  {reportData.summary?.totalCalories || 0}
                  <span className="kpi-unit"> kcal</span>
                </div>
                <ChangeBadge
                  value={reportData.comparison?.totalCalories?.changePercent}
                  isPercent
                />
              </div>
              <div className="kpi-card">
                <div className="kpi-label">达标率</div>
                <div className="kpi-value">
                  {reportData.compliance?.rate || 0}
                  <span className="kpi-unit">%</span>
                </div>
                <ChangeBadge value={reportData.comparison?.complianceRate?.change} isPercent />
              </div>
              <div className="kpi-card">
                <div className="kpi-label">记录天数</div>
                <div className="kpi-value">
                  {reportData.summary?.recordDays || 0}
                  <span className="kpi-unit"> 天</span>
                </div>
                <ChangeBadge value={reportData.comparison?.recordDays?.change} unit=" 天" />
              </div>
            </div>

            {/* 营养素细分 */}
            <div className="report-macro-row">
              <div className="macro-item macro-item--protein">
                <div className="macro-icon">P</div>
                <div className="macro-info">
                  <div className="macro-label">蛋白质</div>
                  <div className="macro-value">{reportData.summary?.avgProtein || 0}g/天</div>
                </div>
                <ChangeBadge value={reportData.comparison?.avgProtein?.change} unit="g" />
              </div>
              <div className="macro-item macro-item--carbs">
                <div className="macro-icon">C</div>
                <div className="macro-info">
                  <div className="macro-label">碳水</div>
                  <div className="macro-value">{reportData.summary?.avgCarbs || 0}g/天</div>
                </div>
                <ChangeBadge value={reportData.comparison?.avgCarbs?.change} unit="g" />
              </div>
              <div className="macro-item macro-item--fat">
                <div className="macro-icon">F</div>
                <div className="macro-info">
                  <div className="macro-label">脂肪</div>
                  <div className="macro-value">{reportData.summary?.avgFat || 0}g/天</div>
                </div>
                <ChangeBadge value={reportData.comparison?.avgFat?.change} unit="g" />
              </div>
            </div>

            {/* 图表区域 */}
            <div className="report-charts-grid">
              <WeeklyTrendChart
                dailyData={reportData.dailyData}
                dailyTarget={reportData.dailyTarget}
              />
              <DietStructureChart
                structure={reportData.dietaryStructure}
                lastWeekStructure={reportData.lastWeekStructure}
              />
              <NutrientRadarChart
                summary={reportData.summary}
                dietaryStructure={reportData.dietaryStructure}
                compliance={reportData.compliance}
                dailyTarget={reportData.dailyTarget}
                primaryGoal={reportData.primaryGoal}
              />
            </div>

            {/* AI 分析 */}
            <AIReportPanel aiData={aiData} isLoading={aiLoading} />

            {/* 页脚 */}
            <div className="report-footer">
              <span>健康饮食助手 · 营养画像报告</span>
              <span>生成时间：{new Date().toLocaleString('zh-CN')}</span>
            </div>
          </div>
        </>
      )}
    </div>
  );
}