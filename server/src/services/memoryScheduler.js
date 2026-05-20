import cron from 'node-cron';
import {
  upsertMemorySummary,
  getMemorySummary,
  insertDietLog,
  getAllDietLogs,
  getActiveUserIds,
} from '../models/Memory.js';

let tasks = [];

export function startMemoryScheduler() {
  console.log('⏰ 启动记忆定时调度器...');

  const dailyTask = cron.schedule('0 0 * * *', async () => {
    console.log('� [每日任务] 00:00 - 清理旧数据');
    try {
      const userIds = await getActiveUserIds(7);
      for (const uid of userIds) {
        await insertDietLog(uid, {
          food: '自动签到',
          mealType: 'water',
          quantity: '1',
          calories: 0,
          time: new Date().toISOString(),
          note: '每日自动签到',
        });
      }
      console.log(`  ✅ 已为 ${userIds.length} 个活跃用户签到`);
    } catch (e) {
      console.error('  ❌ 每日任务失败:', e.message);
    }
  }, { timezone: 'Asia/Shanghai' });

  const weeklyTask = cron.schedule('0 0 * * 0', async () => {
    console.log('📊 [每周任务] 周日 00:00 - 更新记忆摘要');
    try {
      const userIds = await getActiveUserIds(7);
      for (const uid of userIds) {
        const existingSummary = await getMemorySummary(uid).catch(() => null);
        const logs = await getAllDietLogs(uid, 7);

        const totalRecords = logs.length;
        const recordedDays = new Set(logs.map(l => l.log_date)).size;
        const totalCalories = logs.reduce((sum, l) => sum + (l.calories || 0), 0);
        const avgCalories = recordedDays > 0 ? Math.round(totalCalories / recordedDays) : 0;

        const foodCount = {};
        for (const log of logs) {
          const f = log.food;
          if (f && f !== '自动签到') {
            foodCount[f] = (foodCount[f] || 0) + 1;
          }
        }

        const sorted = Object.entries(foodCount).sort((a, b) => b[1] - a[1]);
        const topFoods = sorted.slice(0, 5).map(e => e[0]);

        const corrections = existingSummary?.corrections || [];
        const safetyRecords = existingSummary?.safetyRecords || [];
        const feedbackSummary = existingSummary?.feedbackSummary || '暂无反馈';

        const now = new Date();
        const weekStart = new Date(now);
        weekStart.setDate(now.getDate() - now.getDay());
        const weekEnd = new Date();

        await upsertMemorySummary(uid, {
          weekStart: weekStart.toISOString().split('T')[0],
          weekEnd: weekEnd.toISOString().split('T')[0],
          recordedDays,
          totalRecords,
          avgCalories: avgCalories > 0 ? `${avgCalories} kcal/天` : '暂无数据',
          topFoods,
          feedbackSummary,
          corrections,
          safetyRecords,
          recentDietSummary: {
            avgDailyCalories: avgCalories,
            topFoods,
            totalRecords,
          },
        });
      }
      console.log(`  ✅ 已为 ${userIds.length} 个用户更新记忆摘要`);
    } catch (e) {
      console.error('  ❌ 每周任务失败:', e.message);
    }
  }, { timezone: 'Asia/Shanghai' });

  const monthlyTask = cron.schedule('0 0 1 * *', async () => {
    console.log('📈 [每月任务] 1日 00:00 - 营养趋势分析');
    try {
      const userIds = await getActiveUserIds(30);
      for (const uid of userIds) {
        const logs = await getAllDietLogs(uid, 30);
        const totalCalories = logs.reduce((sum, l) => sum + (l.calories || 0), 0);
        const days = new Set(logs.map(l => l.log_date)).size || 1;
        const avgMonthly = Math.round(totalCalories / days);

        await upsertMemorySummary(uid, {
          recentDietSummary: {
            avgDailyCalories: avgMonthly,
            totalRecords: logs.length,
            trend: '月度汇总',
          },
        });
      }
      console.log(`  ✅ 已为 ${userIds.length} 个用户分析月度趋势`);
    } catch (e) {
      console.error('  ❌ 每月任务失败:', e.message);
    }
  }, { timezone: 'Asia/Shanghai' });

  tasks = [dailyTask, weeklyTask, monthlyTask];

  console.log('  📋 每日签到: 00:00');
  console.log('  📋 每周摘要: 周日 00:00');
  console.log('  📋 每月分析: 1日 00:00');
  console.log('✅ 记忆定时调度器已启动');
}

export function stopMemoryScheduler() {
  for (const task of tasks) {
    task.stop();
  }
  console.log('🛑 记忆定时调度器已停止');
}
