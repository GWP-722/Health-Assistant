import { useState, useEffect, useCallback, useRef } from 'react';
import { useSelector } from 'react-redux';
import { RefreshCw, User, Target, Calendar, TrendingUp, TrendingDown, Minus } from 'lucide-react';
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
  const reportContentRef = useRef(null);

  const loadReport = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetchWeeklyReport(reportType);
      if (res.success) {
        setReportData(res.data);
        setAiData(null);
        fetchAi(res.data);
      } else {
        setError(res.message || '加载失败');
      }
    } catch (err) {
      setError(err.response?.data?.message || err.message || '网络错误');
    } finally {
      setLoading(false);
    }
  }, [token, reportType]);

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
  }, [token, reportType]);

  const handleTypeChange = (type) => {
    setReportType(type);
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
        </div>
        <div className="report-header-right">
          <button className="refresh-btn" onClick={loadReport} disabled={loading}>
            <RefreshCw size={16} className={loading ? 'spin' : ''} />
            {loading ? '加载中...' : '刷新'}
          </button>
        </div>
      </div>

      {error && (
        <div className="report-error">
          <p>{error}</p>
          <button onClick={loadReport}>重试</button>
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