import fs from 'fs-extra';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const MEMORY_ROOT = path.join(__dirname, '../../memory');
const TEMPLATE_DIR = MEMORY_ROOT;

/**
 * 长期记忆管理器（OpenClaw文件体系）
 *
 * 负责：
 * 1. 按 userId 创建/读取/更新记忆目录
 * 2. 管理 Markdown + JSON 文件读写
 * 3. 提取结构化记忆数据供 AI 使用
 * 4. 自动记录用户信息、偏好、饮食记录等
 */
class MemoryManager {
  constructor(userId) {
    if (!userId) throw new Error('MemoryManager 需要有效的 userId');
    this.userId = String(userId);
    this.userDir = path.join(MEMORY_ROOT, this.userId);
    this.logsDir = path.join(this.userDir, 'logs');
    this.initialized = false;
  }

  /**
   * 初始化用户记忆目录：从模板复制文件
   * @returns {Promise<boolean>}
   */
  async initialize(extraData = {}) {
    try {
      await fs.ensureDir(this.logsDir);
      this._username = extraData.username || '';

      const files = {
        'IDENTITY.md': 'IDENTITY_TEMPLATE.md',
        'USER.md': 'USER_TEMPLATE.md',
        'MEMORY.md': 'MEMORY_TEMPLATE.md',
        'preferences.json': 'preferences_template.json',
      };

      for (const [dest, src] of Object.entries(files)) {
        const destPath = path.join(this.userDir, dest);
        const exists = await fs.pathExists(destPath);
        if (!exists) {
          const srcPath = path.join(TEMPLATE_DIR, src);
          if (await fs.pathExists(srcPath)) {
            const content = await fs.readFile(srcPath, 'utf-8');
            const now = new Date().toISOString();
            const username = this._username || '';
            const processed = content
              .replace(/\{\{createdAt\}\}/g, now)
              .replace(/\{\{updatedAt\}\}/g, now)
              .replace(/\{\{username\}\}/g, username)
              .replace(/\{\{name\}\}/g, '')
              .replace(/\{\{nickname\}\}/g, '')
              .replace(/\{\{gender\}\}/g, '')
              .replace(/\{\{birthYear\}\}/g, '')
              .replace(/\{\{height\}\}/g, '')
              .replace(/\{\{weight\}\}/g, '')
              .replace(/\{\{bmi\}\}/g, '')
              .replace(/\{\{conditions\}\}/g, '无')
              .replace(/\{\{allergies\}\}/g, '无')
              .replace(/\{\{medications\}\}/g, '无')
              .replace(/\{\{notes\}\}/g, '')
              .replace(/\{\{favoriteFoods\}\}/g, '无')
              .replace(/\{\{dislikedFoods\}\}/g, '无')
              .replace(/\{\{dietaryRestrictions\}\}/g, '无')
              .replace(/\{\{tastePreference\}\}/g, '未设置')
              .replace(/\{\{dietStyle\}\}/g, '未设置')
              .replace(/\{\{stapleFoods\}\}/g, '未设置')
              .replace(/\{\{proteinSources\}\}/g, '未设置')
              .replace(/\{\{vegetables\}\}/g, '未设置')
              .replace(/\{\{primaryGoal\}\}/g, '未设置')
              .replace(/\{\{targetWeight\}\}/g, '未设置')
              .replace(/\{\{goalTimeline\}\}/g, '未设置')
              .replace(/\{\{dailyCalorieTarget\}\}/g, '2000')
              .replace(/\{\{macroRatio\}\}/g, 'carb50_protein25_fat25')
              .replace(/\{\{mealsPerDay\}\}/g, '3')
              .replace(/\{\{hasBreakfast\}\}/g, '是')
              .replace(/\{\{commonQuestions\}\}/g, '无')
              .replace(/\{\{weekStart\}\}/g, this._getMonday())
              .replace(/\{\{weekEnd\}\}/g, this._getSunday())
              .replace(/\{\{recordedDays\}\}/g, '0')
              .replace(/\{\{totalRecords\}\}/g, '0')
              .replace(/\{\{avgCalories\}\}/g, '暂无数据')
              .replace(/\{\{topFoods\}\}/g, '暂无数据')
              .replace(/\{\{feedbackSummary\}\}/g, '暂无反馈')
              .replace(/\{\{corrections\}\}/g, '暂无纠正记录')
              .replace(/\{\{safetyRecords\}\}/g, '暂无安全风险记录');
            await fs.writeFile(destPath, processed, 'utf-8');
          }
        }
      }

      // SOUL.md 软链接或复制
      const soulPath = path.join(this.userDir, 'SOUL.md');
      if (!(await fs.pathExists(soulPath))) {
        const srcSoul = path.join(TEMPLATE_DIR, 'SOUL.md');
        if (await fs.pathExists(srcSoul)) {
          await fs.copyFile(srcSoul, soulPath);
        }
      }

      // preferences.json 初始化时间戳
      const prefPath = path.join(this.userDir, 'preferences.json');
      if (await fs.pathExists(prefPath)) {
        const pref = await fs.readJson(prefPath);
        if (!pref.metadata.createdAt) {
          pref.metadata.createdAt = new Date().toISOString();
        }
        pref.metadata.updatedAt = new Date().toISOString();
        await fs.writeJson(prefPath, pref, { spaces: 2 });
      }

      this.initialized = true;
      return true;
    } catch (error) {
      console.error(`❌ 初始化记忆目录失败 (${this.userId}):`, error.message);
      return false;
    }
  }

  /**
   * 加载所有记忆文件，转换为结构化数据
   * @returns {Promise<object>} { identity, user, memory, preferences, soul }
   */
  async loadMemory() {
    if (!this.initialized) await this.initialize();

    const result = {
      identity: null,
      user: null,
      memory: null,
      preferences: null,
      soul: null,
      loadedAt: new Date().toISOString(),
    };

    try {
      result.identity = await this._loadMarkdown('IDENTITY.md');
      result.user = await this._loadMarkdown('USER.md');
      result.memory = await this._loadMarkdown('MEMORY.md');
      result.soul = await this._loadMarkdown('SOUL.md');
      result.preferences = await this._loadJson('preferences.json');
      return result;
    } catch (error) {
      console.error(`❌ 加载记忆失败 (${this.userId}):`, error.message);
      return result;
    }
  }

  /**
   * 加载 AI 上下文摘要（精简版，用于注入 system prompt）
   * @returns {Promise<string>}
   */
  async loadContextSummary() {
    if (!this.initialized) await this.initialize();

    try {
      const pref = await this._loadJson('preferences.json');
      if (!pref) return '';

      const parts = [];

      if (pref.identity?.name || pref.identity?.username) {
        const displayName = pref.identity.name || pref.identity.username || '';
        parts.push(`用户：${displayName}${pref.identity.gender ? `（${pref.identity.gender}）` : ''}${pref.identity.height ? `，${pref.identity.height}cm/${pref.identity.weight}kg` : ''}`);
      }

      if (pref.health?.primaryGoal) {
        const goalMap = { weight_loss: '减脂', muscle_gain: '增肌', balanced: '均衡饮食' };
        parts.push(`目标：${goalMap[pref.health.primaryGoal] || pref.health.primaryGoal}`);
      }

      if (pref.dietary?.allergies?.length > 0 || pref.identity?.allergies?.length > 0) {
        const allAllergies = [...(pref.dietary?.allergies || []), ...(pref.identity?.allergies || [])];
        parts.push(`⚠️ 过敏源：${allAllergies.join('、')}`);
      }

      if (pref.dietary?.dietaryRestrictions?.length > 0) {
        parts.push(`饮食限制：${pref.dietary.dietaryRestrictions.join('、')}`);
      }

      if (pref.dietary?.dislikedFoods?.length > 0) {
        parts.push(`不喜欢：${pref.dietary.dislikedFoods.join('、')}`);
      }

      if (pref.identity?.conditions?.length > 0) {
        parts.push(`健康状况：${pref.identity.conditions.join('、')}`);
      }

      // 最近饮食
      const recentLogs = await this.loadRecentDietLogs(3);
      if (recentLogs.length > 0) {
        const recentFoods = recentLogs.flatMap(l => l.meals || []).map(m => m.food).slice(-5);
        if (recentFoods.length > 0) parts.push(`最近饮食：${recentFoods.join('、')}`);
      }

      return parts.length > 0 ? `\n【用户记忆】${parts.join(' | ')}\n` : '';
    } catch {
      return '';
    }
  }

  /**
   * 更新 IDENTITY.md
   * @param {object} data - { name, nickname, gender, birthYear, height, weight, conditions[], allergies[], medications[], notes }
   */
  async updateIdentity(data) {
    if (!this.initialized) await this.initialize();
    return this._updateMarkdownFile('IDENTITY.md', 'IDENTITY_TEMPLATE.md', data, '身份信息');
  }

  /**
   * 更新 USER.md
   * @param {object} data - 饮食偏好相关字段
   */
  async updateUser(data) {
    if (!this.initialized) await this.initialize();
    return this._updateMarkdownFile('USER.md', 'USER_TEMPLATE.md', data, '饮食偏好');
  }

  /**
   * 更新 MEMORY.md
   * @param {object} data - 记忆相关字段
   */
  async updateMemory(data) {
    if (!this.initialized) await this.initialize();
    return this._updateMarkdownFile('MEMORY.md', 'MEMORY_TEMPLATE.md', data, '长期记忆');
  }

  /**
   * 更新 preferences.json（结构化数据同步）
   * @param {string} section - dietary/health/identity
   * @param {object} data - 更新的字段
   */
  async updatePreferences(section, data) {
    if (!this.initialized) await this.initialize();

    try {
      const prefPath = path.join(this.userDir, 'preferences.json');
      let pref = {};

      if (await fs.pathExists(prefPath)) {
        pref = await fs.readJson(prefPath);
      } else {
        const templatePath = path.join(TEMPLATE_DIR, 'preferences_template.json');
        if (await fs.pathExists(templatePath)) {
          pref = await fs.readJson(templatePath);
        }
      }

      if (!pref[section]) pref[section] = {};

      // 智能合并数组字段：去重追加
      for (const [key, value] of Object.entries(data)) {
        if (Array.isArray(value) && Array.isArray(pref[section][key])) {
          const merged = [...pref[section][key]];
          for (const item of value) {
            if (!merged.includes(item)) merged.push(item);
          }
          pref[section][key] = merged;
        } else if (value !== null && value !== undefined && value !== '') {
          pref[section][key] = value;
        }
      }

      pref.metadata.updatedAt = new Date().toISOString();
      await fs.writeJson(prefPath, pref, { spaces: 2 });
      return true;
    } catch (error) {
      console.error(`❌ 更新偏好失败 (${this.userId}):`, error.message);
      return false;
    }
  }

  /**
   * 记录当日饮食日志
   * @param {object} meal - { food, mealType, quantity, calories, time, note }
   */
  async logDietRecord(meal) {
    if (!this.initialized) await this.initialize();

    try {
      const today = new Date().toISOString().split('T')[0];
      const logPath = path.join(this.logsDir, `diet-${today}.json`);

      let log = { date: today, meals: [], totalCalories: 0, updatedAt: new Date().toISOString() };

      if (await fs.pathExists(logPath)) {
        log = await fs.readJson(logPath);
      }

      const entry = {
        food: meal.food || meal.foodName || '',
        mealType: meal.mealType || meal.meal || 'snack',
        quantity: meal.quantity || '',
        calories: meal.calories || 0,
        time: meal.time || new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' }),
        note: meal.note || '',
      };

      log.meals.push(entry);
      log.totalCalories = log.meals.reduce((sum, m) => sum + (Number(m.calories) || 0), 0);
      log.updatedAt = new Date().toISOString();

      await fs.writeJson(logPath, log, { spaces: 2 });
      return true;
    } catch (error) {
      console.error(`❌ 记录饮食失败 (${this.userId}):`, error.message);
      return false;
    }
  }

  /**
   * 记录安全风险日志
   * @param {string} message - 触发安全规则的消息
   * @param {string} level - 风险等级 WARN/URGENT/BLOCK
   */
  async logSafetyRecord(message, level) {
    if (!this.initialized) await this.initialize();

    try {
      const today = new Date().toISOString().split('T')[0];
      const logPath = path.join(this.logsDir, `safety-${today}.json`);

      let log = { date: today, records: [], updatedAt: new Date().toISOString() };

      if (await fs.pathExists(logPath)) {
        log = await fs.readJson(logPath);
      }

      log.records.push({
        message: message.substring(0, 200),
        level,
        timestamp: new Date().toISOString(),
      });
      log.updatedAt = new Date().toISOString();

      await fs.writeJson(logPath, log, { spaces: 2 });
      return true;
    } catch (error) {
      console.error(`❌ 记录安全日志失败 (${this.userId}):`, error.message);
      return false;
    }
  }

  /**
   * 记录用户反馈
   * @param {'up'|'down'} type
   * @param {string} message - 被反馈的 AI 回复摘要
   */
  async recordFeedback(type, message) {
    if (!this.initialized) await this.initialize();

    try {
      const prefPath = path.join(this.userDir, 'preferences.json');
      if (!(await fs.pathExists(prefPath))) return false;

      const pref = await fs.readJson(prefPath);
      if (!pref.feedbackHistory) pref.feedbackHistory = [];

      pref.feedbackHistory.push({
        type,
        message: message?.substring(0, 150) || '',
        timestamp: new Date().toISOString(),
      });

      if (pref.feedbackHistory.length > 50) {
        pref.feedbackHistory = pref.feedbackHistory.slice(-50);
      }

      pref.metadata.updatedAt = new Date().toISOString();
      await fs.writeJson(prefPath, pref, { spaces: 2 });
      return true;
    } catch (error) {
      console.error(`❌ 记录反馈失败 (${this.userId}):`, error.message);
      return false;
    }
  }

  /**
   * 读取最近 N 天的饮食日志
   * @param {number} days - 天数
   * @returns {Promise<Array>} 日志数组
   */
  async loadRecentDietLogs(days = 7) {
    if (!this.initialized) await this.initialize();

    try {
      if (!(await fs.pathExists(this.logsDir))) return [];

      const files = await fs.readdir(this.logsDir);
      const dietFiles = files
        .filter(f => f.startsWith('diet-') && f.endsWith('.json'))
        .sort()
        .reverse()
        .slice(0, days);

      const logs = [];
      for (const file of dietFiles) {
        try {
          const data = await fs.readJson(path.join(this.logsDir, file));
          logs.push(data);
        } catch { /* skip corrupt files */ }
      }

      return logs;
    } catch (error) {
      console.error(`❌ 读取饮食日志失败 (${this.userId}):`, error.message);
      return [];
    }
  }

  /**
   * 获取当前日期的日志文件路径
   */
  getTodayLogPath() {
    const today = new Date().toISOString().split('T')[0];
    return path.join(this.logsDir, `diet-${today}.json`);
  }

  /**
   * 确保记忆目录已初始化（对外公开方法）
   */
  async ensureInit(extraData = {}) {
    if (!this.initialized) await this.initialize(extraData);
  }

  // ─── 内部工具方法 ─────────────────────────────

  /**
   * 读取 Markdown 文件并返回原始内容
   * @param {string} fileName - 文件名
   * @returns {Promise<string|null>}
   */
  async _loadMarkdown(fileName) {
    try {
      const filePath = path.join(this.userDir, fileName);
      if (!(await fs.pathExists(filePath))) return null;
      return await fs.readFile(filePath, 'utf-8');
    } catch {
      return null;
    }
  }

  /**
   * 读取 JSON 文件并返回解析后的对象
   * @param {string} fileName - 文件名
   * @returns {Promise<object|null>}
   */
  async _loadJson(fileName) {
    try {
      const filePath = path.join(this.userDir, fileName);
      if (!(await fs.pathExists(filePath))) return null;
      return await fs.readJson(filePath);
    } catch {
      return null;
    }
  }

  /**
   * 通用 Markdown 文件更新方法
   * 读取现有内容或模板，替换占位符
   */
  async _updateMarkdownFile(targetFile, templateFile, data, logLabel) {
    try {
      const targetPath = path.join(this.userDir, targetFile);

      let content = '';
      if (await fs.pathExists(targetPath)) {
        content = await fs.readFile(targetPath, 'utf-8');
      } else {
        const templatePath = path.join(TEMPLATE_DIR, templateFile);
        if (await fs.pathExists(templatePath)) {
          content = await fs.readFile(templatePath, 'utf-8');
        }
      }

      if (!content) return false;

      const now = new Date().toISOString();
      content = content.replace(/\{\{updatedAt\}\}/g, now)
        .replace(/> 最后更新：.*$/m, `> 最后更新：${now}`)
        .replace(/> 自动生成于：\{\{createdAt\}\}/g, `> 自动生成于：${now}`);

      // 替换占位符 + 更新已有字段
      for (const [key, value] of Object.entries(data)) {
        const placeholder = `{{${key}}}`;
        const displayVal = Array.isArray(value) ? value.join('、') : String(value ?? '');

        if (content.includes(placeholder)) {
          content = content.replace(new RegExp(`\\{\\{${key}\\}\\}`, 'g'), displayVal || '无');
        } else {
          // 占位符已被消费，尝试更新 Markdown 格式的已有字段
          const fieldPatterns = [
            new RegExp(`(\\*\\*${key}\\*\\*[：:]\\s*)[^\\n]*`, 'g'),
            new RegExp(`(\\*\\*${key}\\*\\*[：:]\\s*\\n\\s*-\\s*)[^\\n]*`, 'g'),
          ];
          for (const pat of fieldPatterns) {
            if (pat.test(content)) {
              content = content.replace(pat, `$1${displayVal || '无'}`);
            }
          }
        }
      }

      // 追加更新日志表格行
      const logSection = `| ${now.split('T')[0]} | 更新${logLabel} | 用户对话触发 |`;
      const logMarkers = ['身份记录更新日志', '偏好更新日志', '历史摘要归档'];

      for (const marker of logMarkers) {
        const idx = content.indexOf(marker);
        if (idx > -1) {
          const sepIdx = content.indexOf('|------', idx);
          if (sepIdx > -1) {
            const afterHeader = content.indexOf('\n', sepIdx) + 1;
            const existing = content.substring(afterHeader);
            const today = now.split('T')[0];
            if (!existing.startsWith(`| ${today}`)) {
              content = content.substring(0, afterHeader) + logSection + '\n' + existing;
            }
          }
          break;
        }
      }

      await fs.writeFile(targetPath, content, 'utf-8');
      return true;
    } catch (error) {
      console.error(`❌ 更新 Markdown 失败 (${this.userId}/${targetFile}):`, error.message);
      return false;
    }
  }

  _getMonday() {
    const d = new Date();
    d.setDate(d.getDate() - d.getDay() + 1);
    return d.toISOString().split('T')[0];
  }

  _getSunday() {
    const d = new Date();
    d.setDate(d.getDate() - d.getDay() + 7);
    return d.toISOString().split('T')[0];
  }
}

export default MemoryManager;
