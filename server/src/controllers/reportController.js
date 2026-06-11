import supabase from '../config/supabase.js';
import config from '../config/index.js';
import { getReportCache, setReportCache, getAiCache, setAiCache } from '../utils/reportCache.js';

const LOCAL_DATE_FMT = (d) => {
  const yy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
};

export async function getWeeklyReport(req, res, next) {
  try {
    const userId = req.user.userId;
    const type = req.query.type || 'week';
    const offset = parseInt(req.query.offset) || 0;
    const forceRefresh = req.query.refresh === '1';

    const now = new Date();
    const dayOfWeek = now.getDay() || 7;

    if (type === 'month') {
      const targetMonth = new Date(now.getFullYear(), now.getMonth() + offset, 1);
      const periodStart = new Date(targetMonth.getFullYear(), targetMonth.getMonth(), 1);
      const periodEnd = new Date(targetMonth.getFullYear(), targetMonth.getMonth() + 1, 0);
      const prevStart = new Date(targetMonth.getFullYear(), targetMonth.getMonth() - 1, 1);
      const prevEnd = new Date(targetMonth.getFullYear(), targetMonth.getMonth(), 0);
      const periodLabel = `${targetMonth.getFullYear()}年${targetMonth.getMonth() + 1}月`;
      const thisWeekStart = LOCAL_DATE_FMT(periodStart);
      const thisWeekEnd = LOCAL_DATE_FMT(periodEnd);
      const lastWeekStart = LOCAL_DATE_FMT(prevStart);
      const lastWeekEnd = LOCAL_DATE_FMT(prevEnd);

      if (!forceRefresh) {
        const cached = getReportCache(userId, type, thisWeekStart, thisWeekEnd);
        if (cached) {
          return res.json({ success: true, data: cached, fromCache: true });
        }
      }

      const [thisWeekLogs, lastWeekLogs, userProfile, userPrefs] = await Promise.all([
        fetchDietLogs(userId, thisWeekStart, thisWeekEnd),
        fetchDietLogs(userId, lastWeekStart, lastWeekEnd),
        fetchUserProfile(userId),
        fetchUserPreferences(userId),
      ]);

      const thisWeek = aggregateByDay(thisWeekLogs, thisWeekStart, thisWeekEnd);
      const lastWeek = aggregateByDay(lastWeekLogs, lastWeekStart, lastWeekEnd);
      const thisWeekSummary = computeSummary(thisWeek.dailyData);
      const lastWeekSummary = computeSummary(lastWeek.dailyData);
      const dailyTarget = Number(userPrefs?.daily_calorie_target) || 2000;
      const primaryGoal = userPrefs?.primary_goal || 'balanced';
      const thisWeekCompliance = computeCompliance(thisWeek.dailyData, dailyTarget);
      const lastWeekCompliance = computeCompliance(lastWeek.dailyData, dailyTarget);
      const dietaryStructure = computeDietaryStructure(thisWeek.summary);
      const lastWeekStructure = computeDietaryStructure(lastWeek.summary);

      const comparison = buildComparison(thisWeekSummary, lastWeekSummary, thisWeekCompliance, lastWeekCompliance, thisWeek, lastWeek);

      const goalMap = { weight_loss: '减脂', muscle_gain: '增肌', balanced: '均衡饮食' };

      const data = {
        userInfo: {
          nickname: userProfile?.nickname || userProfile?.username || '',
          primaryGoal: goalMap[primaryGoal] || primaryGoal,
          dailyTarget,
          periodLabel,
          reportType: type,
        },
        dailyData: thisWeek.dailyData,
        summary: thisWeekSummary,
        dietaryStructure,
        lastWeekStructure,
        compliance: thisWeekCompliance,
        dailyTarget,
        primaryGoal,
        comparison,
        period: { start: thisWeekStart, end: thisWeekEnd, label: periodLabel },
        offset,
      };

      setReportCache(userId, type, thisWeekStart, thisWeekEnd, data);

      return res.json({
        success: true,
        data,
        fromCache: false,
      });
    }

    // Week mode
    const thisMonday = new Date(now);
    thisMonday.setDate(now.getDate() - dayOfWeek + 1 + offset * 7);
    const thisSunday = new Date(thisMonday);
    thisSunday.setDate(thisMonday.getDate() + 6);

    const lastMonday = new Date(thisMonday);
    lastMonday.setDate(thisMonday.getDate() - 7);
    const lastSunday = new Date(lastMonday);
    lastSunday.setDate(lastMonday.getDate() + 6);

    const periodStart = thisMonday;
    const periodEnd = thisSunday;
    const prevStart = lastMonday;
    const prevEnd = lastSunday;
    const periodLabel = getWeekLabel(thisMonday, thisSunday);

    const thisWeekStart = LOCAL_DATE_FMT(periodStart);
    const thisWeekEnd = LOCAL_DATE_FMT(periodEnd);
    const lastWeekStart = LOCAL_DATE_FMT(prevStart);
    const lastWeekEnd = LOCAL_DATE_FMT(prevEnd);

    if (!forceRefresh) {
      const cached = getReportCache(userId, type, thisWeekStart, thisWeekEnd);
      if (cached) {
        return res.json({ success: true, data: cached, fromCache: true });
      }
    }

    const [thisWeekLogs, lastWeekLogs, userProfile, userPrefs] = await Promise.all([
      fetchDietLogs(userId, thisWeekStart, thisWeekEnd),
      fetchDietLogs(userId, lastWeekStart, lastWeekEnd),
      fetchUserProfile(userId),
      fetchUserPreferences(userId),
    ]);

    const thisWeek = aggregateByDay(thisWeekLogs, thisWeekStart, thisWeekEnd);
    const lastWeek = aggregateByDay(lastWeekLogs, lastWeekStart, lastWeekEnd);

    const thisWeekSummary = computeSummary(thisWeek.dailyData);
    const lastWeekSummary = computeSummary(lastWeek.dailyData);

    const dailyTarget = Number(userPrefs?.daily_calorie_target) || 2000;
    const primaryGoal = userPrefs?.primary_goal || 'balanced';

    const thisWeekCompliance = computeCompliance(thisWeek.dailyData, dailyTarget);
    const lastWeekCompliance = computeCompliance(lastWeek.dailyData, dailyTarget);

    const dietaryStructure = computeDietaryStructure(thisWeek.summary);
    const lastWeekStructure = computeDietaryStructure(lastWeek.summary);

    const comparison = buildComparison(thisWeekSummary, lastWeekSummary, thisWeekCompliance, lastWeekCompliance, thisWeek, lastWeek);

    const goalMap = { weight_loss: '减脂', muscle_gain: '增肌', balanced: '均衡饮食' };

    const userInfo = {
      nickname: userProfile?.nickname || userProfile?.username || '',
      primaryGoal: goalMap[primaryGoal] || primaryGoal,
      dailyTarget,
      periodLabel,
      reportType: type,
    };

    const data = {
      userInfo,
      dailyData: thisWeek.dailyData,
      summary: thisWeekSummary,
      dietaryStructure,
      lastWeekStructure,
      compliance: thisWeekCompliance,
      dailyTarget,
      primaryGoal,
      comparison,
      period: { start: thisWeekStart, end: thisWeekEnd, label: periodLabel },
      offset,
    };

    setReportCache(userId, type, thisWeekStart, thisWeekEnd, data);

    res.json({
      success: true,
      data,
      fromCache: false,
    });
  } catch (error) {
    next(error);
  }
}

function buildComparison(thisWeekSummary, lastWeekSummary, thisWeekCompliance, lastWeekCompliance, thisWeek, lastWeek) {
  return {
    totalCalories: {
      current: thisWeekSummary.totalCalories,
      previous: lastWeekSummary.totalCalories,
      change: thisWeekSummary.totalCalories - lastWeekSummary.totalCalories,
      changePercent: lastWeekSummary.totalCalories > 0
        ? Math.round((thisWeekSummary.totalCalories - lastWeekSummary.totalCalories) / lastWeekSummary.totalCalories * 100)
        : 0,
    },
    avgDailyCalories: {
      current: thisWeekSummary.avgDailyCalories,
      previous: lastWeekSummary.avgDailyCalories,
      change: thisWeekSummary.avgDailyCalories - lastWeekSummary.avgDailyCalories,
    },
    avgProtein: {
      current: thisWeekSummary.avgProtein,
      previous: lastWeekSummary.avgProtein,
      change: Math.round((thisWeekSummary.avgProtein - lastWeekSummary.avgProtein) * 10) / 10,
    },
    avgCarbs: {
      current: thisWeekSummary.avgCarbs,
      previous: lastWeekSummary.avgCarbs,
      change: Math.round((thisWeekSummary.avgCarbs - lastWeekSummary.avgCarbs) * 10) / 10,
    },
    avgFat: {
      current: thisWeekSummary.avgFat,
      previous: lastWeekSummary.avgFat,
      change: Math.round((thisWeekSummary.avgFat - lastWeekSummary.avgFat) * 10) / 10,
    },
    complianceRate: {
      current: thisWeekCompliance.rate,
      previous: lastWeekCompliance.rate,
      change: Math.round((thisWeekCompliance.rate - lastWeekCompliance.rate) * 10) / 10,
    },
    recordDays: {
      current: thisWeek.dailyData.length,
      previous: lastWeek.dailyData.length,
      change: thisWeek.dailyData.length - lastWeek.dailyData.length,
    },
  };
}

export async function getAiEvaluation(req, res, next) {
  try {
    const userId = req.user.userId;
    const { reportData } = req.body;

    if (!reportData) {
      return res.status(400).json({ success: false, message: '缺少报告数据' });
    }

    const type = reportData.reportType || (reportData.period?.label?.includes('月') ? 'month' : 'week');
    const periodStart = reportData.period?.start;
    const periodEnd = reportData.period?.end;

    if (periodStart && periodEnd) {
      const cached = getAiCache(userId, type, periodStart, periodEnd);
      if (cached) {
        return res.json({ success: true, data: cached, fromCache: true });
      }
    }

    const prompt = buildAiEvaluationPrompt(reportData);

    const axios = (await import('axios')).default;

    const response = await axios.post(
      config.deepseek.apiUrl,
      {
        model: config.deepseek.model,
        messages: [
          {
            role: 'system',
            content: `你是专业的AI营养师"健康饮食助手"。你需要基于用户的饮食数据分析生成营养周报。

【报告风格要求】
- 口语化、专业、易懂
- 结合用户目标（减脂/增肌/均衡饮食）给出针对性分析
- 指出风险点与优点
- 给出具体可执行的改善建议
- 不做医疗诊断
- 用中文回复

【输出格式】
请严格按以下JSON格式输出，不要输出其他内容：
{
  "overallRating": "整体评价（2-3句话）",
  "intakeAnalysis": "摄入情况详细分析（热量、蛋白质、碳水、脂肪逐项分析，3-5句话）",
  "riskPoints": ["风险点1", "风险点2"],
  "highlights": ["亮点1", "亮点2"],
  "improvements": [
    { "title": "建议标题", "content": "具体可执行的建议内容" }
  ],
  "complianceComment": "达标率相关分析（1-2句话）",
  "weeklyTips": "下周饮食小贴士（1-2句话）"
}`,
          },
          { role: 'user', content: prompt },
        ],
        temperature: 0.7,
        max_tokens: 1500,
      },
      {
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${config.deepseek.apiKey}`,
        },
        timeout: 30000,
      }
    );

    const aiText = response.data.choices[0].message.content;

    let evaluation;
    try {
      const jsonMatch = aiText.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        evaluation = JSON.parse(jsonMatch[0]);
      } else {
        evaluation = { overallRating: aiText, improvements: [] };
      }
    } catch {
      evaluation = { overallRating: aiText, improvements: [] };
    }

    if (periodStart && periodEnd) {
      setAiCache(userId, type, periodStart, periodEnd, evaluation);
    }

    res.json({ success: true, data: evaluation, fromCache: false });
  } catch (error) {
    console.error('AI评估失败:', error.message);
    res.json({
      success: false,
      message: 'AI评估暂时不可用',
      data: {
        overallRating: '当前数据量较少，建议持续记录饮食以获得更准确的分析。',
        intakeAnalysis: '',
        riskPoints: [],
        highlights: [],
        improvements: [
          { title: '坚持记录', content: '每天记录三餐饮食，积累足够数据后系统会提供更精准的分析' },
        ],
        complianceComment: '',
        weeklyTips: '坚持每日记录饮食，是健康管理的第一步！',
      },
    });
  }
}

async function fetchDietLogs(userId, startDate, endDate) {
  const { data, error } = await supabase
    .from('diet_logs')
    .select('*')
    .eq('user_id', userId)
    .gte('meal_date', startDate)
    .lte('meal_date', endDate)
    .order('meal_date', { ascending: true });

  if (error) {
    console.error('查询饮食记录失败:', error.message);
    return [];
  }
  return data || [];
}

async function fetchUserProfile(userId) {
  const { data } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', userId)
    .maybeSingle();
  return data || null;
}

async function fetchUserPreferences(userId) {
  const { data } = await supabase
    .from('user_preferences')
    .select('*')
    .eq('user_id', userId)
    .maybeSingle();
  return data || null;
}

function aggregateByDay(logs, startDate, endDate) {
  const dayMap = {};
  let totalCal = 0, totalProtein = 0, totalCarbs = 0, totalFat = 0;

  for (const log of logs) {
    const date = log.meal_date;
    if (!dayMap[date]) {
      dayMap[date] = {
        date,
        calories: 0,
        protein: 0,
        carbs: 0,
        fat: 0,
        mealCount: 0,
      };
    }
    dayMap[date].calories += Number(log.calories) || 0;
    dayMap[date].protein += Number(log.protein) || 0;
    dayMap[date].carbs += Number(log.carbs) || 0;
    dayMap[date].fat += Number(log.fat) || 0;
    dayMap[date].mealCount += 1;

    totalCal += Number(log.calories) || 0;
    totalProtein += Number(log.protein) || 0;
    totalCarbs += Number(log.carbs) || 0;
    totalFat += Number(log.fat) || 0;
  }

  const allDates = generateDateRange(startDate, endDate);
  const dailyData = allDates.map(date => {
    const d = dayMap[date];
    return {
      date,
      label: formatDateLabel(date),
      calories: d ? Math.round(d.calories) : 0,
      protein: d ? Math.round(d.protein * 10) / 10 : 0,
      carbs: d ? Math.round(d.carbs * 10) / 10 : 0,
      fat: d ? Math.round(d.fat * 10) / 10 : 0,
      mealCount: d ? d.mealCount : 0,
      hasData: !!d,
    };
  });

  return {
    dailyData,
    summary: {
      totalCalories: Math.round(totalCal),
      totalProtein: Math.round(totalProtein * 10) / 10,
      totalCarbs: Math.round(totalCarbs * 10) / 10,
      totalFat: Math.round(totalFat * 10) / 10,
      recordDays: logs.length > 0 ? new Set(logs.map(l => l.meal_date)).size : 0,
      totalMeals: logs.length,
    },
  };
}

function generateDateRange(start, end) {
  const dates = [];
  const current = new Date(start + 'T00:00:00');
  const endDate = new Date(end + 'T00:00:00');
  while (current <= endDate) {
    dates.push(LOCAL_DATE_FMT(current));
    current.setDate(current.getDate() + 1);
  }
  return dates;
}

function formatDateLabel(dateStr) {
  const d = new Date(dateStr + 'T00:00:00');
  const weekDays = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
  const M = d.getMonth() + 1;
  const day = d.getDate();
  const wd = weekDays[d.getDay()];
  return `${M}/${day} ${wd}`;
}

function computeSummary(dailyData) {
  const daysWithData = dailyData.filter(d => d.hasData);
  const count = daysWithData.length || 1;

  const totalCalories = dailyData.reduce((s, d) => s + d.calories, 0);
  const totalProtein = dailyData.reduce((s, d) => s + d.protein, 0);
  const totalCarbs = dailyData.reduce((s, d) => s + d.carbs, 0);
  const totalFat = dailyData.reduce((s, d) => s + d.fat, 0);

  return {
    totalCalories: Math.round(totalCalories),
    totalProtein: Math.round(totalProtein * 10) / 10,
    totalCarbs: Math.round(totalCarbs * 10) / 10,
    totalFat: Math.round(totalFat * 10) / 10,
    avgDailyCalories: Math.round(totalCalories / count),
    avgProtein: Math.round((totalProtein / count) * 10) / 10,
    avgCarbs: Math.round((totalCarbs / count) * 10) / 10,
    avgFat: Math.round((totalFat / count) * 10) / 10,
    recordDays: daysWithData.length,
  };
}

function computeCompliance(dailyData, dailyTarget) {
  const daysWithData = dailyData.filter(d => d.hasData);
  if (daysWithData.length === 0) return { rate: 0, compliant: 0, total: 0, overDays: 0, underDays: 0 };

  let compliant = 0;
  let overDays = 0;
  let underDays = 0;

  for (const d of daysWithData) {
    const ratio = d.calories / dailyTarget;
    if (ratio >= 0.8 && ratio <= 1.2) {
      compliant++;
    } else if (ratio > 1.2) {
      overDays++;
    } else {
      underDays++;
    }
  }

  return {
    rate: Math.round((compliant / daysWithData.length) * 100),
    compliant,
    total: daysWithData.length,
    overDays,
    underDays,
  };
}

function computeDietaryStructure(summary) {
  const totalMacro = summary.totalProtein + summary.totalCarbs + summary.totalFat;
  if (totalMacro === 0) {
    return { protein: 0, carbs: 0, fat: 0 };
  }
  return {
    protein: Math.round((summary.totalProtein / totalMacro) * 100),
    carbs: Math.round((summary.totalCarbs / totalMacro) * 100),
    fat: Math.round((summary.totalFat / totalMacro) * 100),
  };
}

function getWeekLabel(monday, sunday) {
  const ms = monday.getMonth() + 1;
  const md = monday.getDate();
  const ss = sunday.getMonth() + 1;
  const sd = sunday.getDate();
  const year = monday.getFullYear();
  const weekNum = getWeekNumber(monday);
  return `${year}年第${weekNum}周 (${ms}/${md}-${ss}/${sd})`;
}

function getWeekNumber(date) {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() + 3 - (d.getDay() + 6) % 7);
  const week1 = new Date(d.getFullYear(), 0, 4);
  return 1 + Math.round(((d - week1) / 86400000 - 3 + (week1.getDay() + 6) % 7) / 7);
}

function buildAiEvaluationPrompt(reportData) {
  const { summary, dailyData, dietaryStructure, compliance, comparison, primaryGoal, dailyTarget, periodLabel } = reportData;

  const goalMap = {
    weight_loss: '减脂',
    muscle_gain: '增肌',
    balanced: '均衡饮食',
  };

  return `请基于以下用户饮食数据生成营养周报分析：

【用户信息】
- 统计周期：${periodLabel}
- 饮食目标：${goalMap[primaryGoal] || primaryGoal}
- 每日热量目标：${dailyTarget} kcal

【本周数据汇总】
- 总热量摄入：${summary.totalCalories} kcal
- 日均热量：${summary.avgDailyCalories} kcal
- 记录天数：${summary.recordDays} 天
- 总蛋白质：${summary.totalProtein}g | 总碳水：${summary.totalCarbs}g | 总脂肪：${summary.totalFat}g
- 日均蛋白质：${summary.avgProtein}g | 日均碳水：${summary.avgCarbs}g | 日均脂肪：${summary.avgFat}g

【膳食结构】
- 蛋白质占比：${dietaryStructure.protein}%
- 碳水占比：${dietaryStructure.carbs}%
- 脂肪占比：${dietaryStructure.fat}%

【达标情况】
- 达标率：${compliance.rate}%（${compliance.compliant}/${compliance.total}天在目标范围80%-120%内）
- 超标天数：${compliance.overDays}天
- 不足天数：${compliance.underDays}天

【与上周对比】
- 总热量变化：${comparison.totalCalories.change > 0 ? '+' : ''}${comparison.totalCalories.change} kcal（${comparison.totalCalories.changePercent > 0 ? '+' : ''}${comparison.totalCalories.changePercent}%）
- 日均热量变化：${comparison.avgDailyCalories.change > 0 ? '+' : ''}${comparison.avgDailyCalories.change} kcal
- 蛋白质日均变化：${comparison.avgProtein.change > 0 ? '+' : ''}${comparison.avgProtein.change}g
- 碳水日均变化：${comparison.avgCarbs.change > 0 ? '+' : ''}${comparison.avgCarbs.change}g
- 脂肪日均变化：${comparison.avgFat.change > 0 ? '+' : ''}${comparison.avgFat.change}g
- 达标率变化：${comparison.complianceRate.change > 0 ? '+' : ''}${comparison.complianceRate.change}%
- 记录天数变化：${comparison.recordDays.change > 0 ? '+' : ''}${comparison.recordDays.change}天

请输出JSON格式的分析结果。`;
}