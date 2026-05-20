import { AlertTriangle, CheckCircle, Lightbulb } from 'lucide-react';

export default function AIReportPanel({ aiData, isLoading }) {
  if (isLoading) {
    return (
      <div className="report-panel report-panel--ai">
        <div className="report-panel-header">
          <h3 className="report-panel-title">AI 营养分析</h3>
        </div>
        <div className="report-panel-body">
          <div className="ai-loading">
            <div className="ai-loading-dots"><span /><span /><span /></div>
            <p>AI 正在分析您的饮食数据...</p>
          </div>
        </div>
      </div>
    );
  }

  if (!aiData) return null;

  const { overallRating, intakeAnalysis, riskPoints, highlights, improvements, complianceComment, weeklyTips } = aiData;

  return (
    <div className="report-panel report-panel--ai">
      <div className="report-panel-header">
        <h3 className="report-panel-title">AI 营养分析</h3>
      </div>
      <div className="report-panel-body">

        {overallRating && (
          <div className="ai-section">
            <h4 className="ai-section-title">整体评价</h4>
            <p className="ai-section-text">{overallRating}</p>
          </div>
        )}

        {intakeAnalysis && (
          <div className="ai-section">
            <h4 className="ai-section-title">摄入分析</h4>
            <p className="ai-section-text">{intakeAnalysis}</p>
          </div>
        )}

        {complianceComment && (
          <div className="ai-section">
            <h4 className="ai-section-title">达标情况</h4>
            <p className="ai-section-text">{complianceComment}</p>
          </div>
        )}

        {(riskPoints?.length > 0 || highlights?.length > 0) && (
          <div className="ai-highlight-grid">
            {highlights?.length > 0 && (
              <div className="ai-highlight-card ai-highlight-card--good">
                <div className="ai-highlight-card-header">
                  <CheckCircle size={16} />
                  <span>做得好的</span>
                </div>
                <ul className="ai-highlight-list">
                  {highlights.map((item, i) => (
                    <li key={i}>{item}</li>
                  ))}
                </ul>
              </div>
            )}
            {riskPoints?.length > 0 && (
              <div className="ai-highlight-card ai-highlight-card--risk">
                <div className="ai-highlight-card-header">
                  <AlertTriangle size={16} />
                  <span>需要注意</span>
                </div>
                <ul className="ai-highlight-list">
                  {riskPoints.map((item, i) => (
                    <li key={i}>{item}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}

        {improvements?.length > 0 && (
          <div className="ai-section">
            <h4 className="ai-section-title">
              <Lightbulb size={16} />
              改善建议
            </h4>
            <div className="ai-improvements">
              {improvements.map((item, i) => (
                <div key={i} className="ai-improvement-item">
                  <div className="ai-improvement-index">{i + 1}</div>
                  <div className="ai-improvement-content">
                    <h5>{item.title}</h5>
                    <p>{item.content}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {weeklyTips && (
          <div className="ai-section ai-section--tips">
            <h4 className="ai-section-title">下周小贴士</h4>
            <p className="ai-section-text">{weeklyTips}</p>
          </div>
        )}
      </div>
    </div>
  );
}