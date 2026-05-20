import {
  LineChart, Line, XAxis, YAxis, CartesianGrid,
  Tooltip, ResponsiveContainer, ReferenceLine, Legend,
} from 'recharts';

function CustomTooltip({ active, payload, label }) {
  if (!active || !payload || payload.length === 0) return null;
  return (
    <div style={{
      background: '#fff', border: '1px solid #e5e7eb', borderRadius: 8,
      padding: '10px 14px', boxShadow: '0 4px 12px rgba(0,0,0,0.1)', fontSize: 13,
    }}>
      <div style={{ fontWeight: 600, marginBottom: 4, color: '#374151' }}>{label}</div>
      {payload.map((entry, i) => (
        <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 6, color: '#6b7280' }}>
          <span style={{
            width: 8, height: 8, borderRadius: '50%',
            background: entry.color, display: 'inline-block',
          }} />
          {entry.name}: <strong>{entry.value} kcal</strong>
        </div>
      ))}
    </div>
  );
}

export default function WeeklyTrendChart({ dailyData, dailyTarget }) {
  if (!dailyData || dailyData.length === 0) {
    return (
      <div className="chart-empty">
        <p>暂无数据，开始记录饮食后将显示热量趋势</p>
      </div>
    );
  }

  return (
    <div className="chart-wrapper">
      <h3 className="chart-title">热量摄入趋势</h3>
      <ResponsiveContainer width="100%" height={280}>
        <LineChart data={dailyData} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
          <XAxis
            dataKey="label"
            tick={{ fontSize: 11, fill: '#9ca3af' }}
            axisLine={{ stroke: '#e5e7eb' }}
            tickLine={false}
          />
          <YAxis
            tick={{ fontSize: 11, fill: '#9ca3af' }}
            axisLine={false}
            tickLine={false}
          />
          <Tooltip content={<CustomTooltip />} />
          <Legend wrapperStyle={{ fontSize: 12, paddingTop: 8 }} />
          {dailyTarget > 0 && (
            <ReferenceLine
              y={dailyTarget}
              stroke="#ef4444"
              strokeDasharray="5 5"
              strokeWidth={1.5}
              label={{
                value: `目标 ${dailyTarget}kcal`,
                position: 'insideTopRight',
                fill: '#ef4444',
                fontSize: 11,
              }}
            />
          )}
          <Line
            type="monotone"
            dataKey="calories"
            name="摄入热量"
            stroke="#4CAF50"
            strokeWidth={2.5}
            dot={{ r: 4, fill: '#4CAF50', strokeWidth: 2, stroke: '#fff' }}
            activeDot={{ r: 6, fill: '#4CAF50', stroke: '#fff', strokeWidth: 2 }}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}