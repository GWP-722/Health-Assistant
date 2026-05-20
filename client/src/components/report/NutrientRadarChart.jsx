import {
  RadarChart, PolarGrid, PolarAngleAxis, PolarRadiusAxis,
  Radar, ResponsiveContainer, Legend,
} from 'recharts';

export default function NutrientRadarChart({ summary, dietaryStructure, compliance, dailyTarget, primaryGoal }) {
  if (!summary || summary.recordDays === 0) {
    return (
      <div className="chart-empty">
        <p>暂无数据，记录饮食后将显示营养素达标率</p>
      </div>
    );
  }

  const calorieRatio = dailyTarget > 0 ? Math.min((summary.avgDailyCalories / dailyTarget) * 100, 150) : 0;
  const proteinTarget = getProteinTarget(primaryGoal, summary.avgDailyCalories);
  const proteinRatio = proteinTarget > 0 ? Math.min((summary.avgProtein / proteinTarget) * 100, 150) : 0;
  const carbTarget = getCarbTarget(primaryGoal, summary.avgDailyCalories);
  const carbRatio = carbTarget > 0 ? Math.min((summary.avgCarbs / carbTarget) * 100, 150) : 0;
  const fatTarget = getFatTarget(primaryGoal, summary.avgDailyCalories);
  const fatRatio = fatTarget > 0 ? Math.min((summary.avgFat / fatTarget) * 100, 150) : 0;

  const data = [
    { name: '热量', value: Math.round(calorieRatio), fullMark: 100 },
    { name: '蛋白质', value: Math.round(proteinRatio), fullMark: 100 },
    { name: '碳水', value: Math.round(carbRatio), fullMark: 100 },
    { name: '脂肪', value: Math.round(fatRatio), fullMark: 100 },
    { name: '记录率', value: Math.round(compliance?.rate || 0), fullMark: 100 },
  ];

  return (
    <div className="chart-wrapper">
      <h3 className="chart-title">营养素达标率</h3>
      <ResponsiveContainer width="100%" height={300}>
        <RadarChart data={data} cx="50%" cy="50%" outerRadius="75%">
          <PolarGrid stroke="#e5e7eb" />
          <PolarAngleAxis
            dataKey="name"
            tick={{ fontSize: 12, fill: '#6b7280' }}
          />
          <PolarRadiusAxis
            angle={90}
            domain={[0, 100]}
            tick={false}
            axisLine={false}
          />
          <Radar
            name="达标率"
            dataKey="value"
            stroke="#4CAF50"
            fill="#4CAF50"
            fillOpacity={0.25}
            strokeWidth={2}
          />
          <Legend wrapperStyle={{ fontSize: 12, paddingTop: 8 }} />
        </RadarChart>
      </ResponsiveContainer>
    </div>
  );
}

function getProteinTarget(goal, avgCal) {
  const ratios = { weight_loss: 0.35, muscle_gain: 0.3, balanced: 0.2 };
  const ratio = ratios[goal] || 0.2;
  return Math.round((avgCal * ratio) / 4);
}

function getCarbTarget(goal, avgCal) {
  const ratios = { weight_loss: 0.35, muscle_gain: 0.45, balanced: 0.5 };
  const ratio = ratios[goal] || 0.5;
  return Math.round((avgCal * ratio) / 4);
}

function getFatTarget(goal, avgCal) {
  const ratios = { weight_loss: 0.3, muscle_gain: 0.25, balanced: 0.3 };
  const ratio = ratios[goal] || 0.3;
  return Math.round((avgCal * ratio) / 9);
}