import {
  PieChart, Pie, Cell, ResponsiveContainer,
  Legend, Tooltip,
} from 'recharts';

const COLORS = {
  protein: '#4CAF50',
  carbs: '#FF9800',
  fat: '#F44336',
};

const CHART_COLORS = [COLORS.protein, COLORS.carbs, COLORS.fat];

function CustomTooltip({ active, payload }) {
  if (!active || !payload || payload.length === 0) return null;
  const entry = payload[0];
  return (
    <div style={{
      background: '#fff', border: '1px solid #e5e7eb', borderRadius: 8,
      padding: '8px 12px', boxShadow: '0 4px 12px rgba(0,0,0,0.1)', fontSize: 13,
    }}>
      <div style={{ fontWeight: 600, color: '#374151' }}>{entry.name}</div>
      <div style={{ color: '#6b7280', marginTop: 2 }}>占比: <strong>{entry.value}%</strong></div>
    </div>
  );
}

function renderLabel({ name, value }) {
  return `${name} ${value}%`;
}

export default function DietStructureChart({ structure, lastWeekStructure }) {
  if (!structure || (structure.protein === 0 && structure.carbs === 0 && structure.fat === 0)) {
    return (
      <div className="chart-empty">
        <p>暂无数据，记录饮食后将显示膳食结构</p>
      </div>
    );
  }

  const data = [
    { name: '蛋白质', value: structure.protein },
    { name: '碳水', value: structure.carbs },
    { name: '脂肪', value: structure.fat },
  ];

  return (
    <div className="chart-wrapper">
      <h3 className="chart-title">膳食结构分析</h3>
      <ResponsiveContainer width="100%" height={280}>
        <PieChart>
          <Pie
            data={data}
            cx="50%"
            cy="50%"
            innerRadius={55}
            outerRadius={95}
            paddingAngle={3}
            dataKey="value"
            label={renderLabel}
            labelLine={{ stroke: '#d1d5db', strokeWidth: 1 }}
          >
            {data.map((entry, i) => (
              <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />
            ))}
          </Pie>
          <Tooltip content={<CustomTooltip />} />
          <Legend
            wrapperStyle={{ fontSize: 12, paddingTop: 4 }}
            iconType="circle"
          />
        </PieChart>
      </ResponsiveContainer>

      {lastWeekStructure && (
        <div className="chart-compare-row">
          <span className="chart-compare-label">上周：</span>
          <span style={{ color: COLORS.protein }}>蛋白质 {lastWeekStructure.protein}%</span>
          <span className="chart-compare-sep">|</span>
          <span style={{ color: COLORS.carbs }}>碳水 {lastWeekStructure.carbs}%</span>
          <span className="chart-compare-sep">|</span>
          <span style={{ color: COLORS.fat }}>脂肪 {lastWeekStructure.fat}%</span>
        </div>
      )}
    </div>
  );
}