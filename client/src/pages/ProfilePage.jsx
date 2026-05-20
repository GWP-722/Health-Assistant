import { useState, useEffect, useCallback } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import {
  User, Mail, Calendar, Ruler, Weight, Activity, Heart, Save,
  AlertCircle, CheckCircle, Utensils, Goal, Target, Clock,
  Coffee, Apple, ChefHat, Leaf, Pill, Stethoscope, FileText
} from 'lucide-react';
import { getProfile, updateProfile } from '../services/profileService.js';
import { refreshUserInfo } from '../store/authSlice.js';
import './ProfilePage.css';

const DIET_TYPES = [
  { value: '', label: '普通' },
  { value: 'vegetarian', label: '素食' },
  { value: 'vegan', label: '纯素' },
  { value: 'low_carb', label: '低碳水' },
  { value: 'keto', label: '生酮' },
  { value: 'mediterranean', label: '地中海' },
  { value: 'high_protein', label: '高蛋白' },
];

const GOAL_TYPES = [
  { value: '', label: '请选择' },
  { value: 'weight_loss', label: '减脂' },
  { value: 'balanced', label: '维持/均衡' },
  { value: 'muscle_gain', label: '增肌' },
];

// ─── 标签输入工具 ───
function TagsInput({ label, icon: Icon, items, onAdd, onRemove, placeholder }) {
  const [input, setInput] = useState('');

  const handleKeyDown = (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      const val = input.trim();
      if (val) { onAdd(val); setInput(''); }
    }
  };

  return (
    <div className="pp-field">
      {label && <label>{Icon && <Icon size={14} />} {label}</label>}
      <div className="pp-tags-wrap">
        {items.map((item, idx) => (
          <span key={idx} className="pp-tag pp-tag--green">
            {item}
            <button className="pp-tag-remove" onClick={() => onRemove(idx)}>&times;</button>
          </span>
        ))}
        <div className="pp-tag-input-wrap">
          <input
            className="pp-tag-input"
            value={input}
            onChange={e => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={placeholder || '输入后按回车添加...'}
          />
          <button className="pp-tag-add" onClick={() => {
            const val = input.trim();
            if (val) { onAdd(val); setInput(''); }
          }}>+</button>
        </div>
      </div>
    </div>
  );
}

function ProfilePage() {
  const dispatch = useDispatch();
  const { token } = useSelector(s => s.auth);

  // ─── 身份档案状态（对齐 IDENTITY.md）───
  const [profile, setProfile] = useState({
    name: '', nickname: '', gender: '', birthYear: '',
    height: '', weight: '', bmi: null, age: '',
    conditions: [], allergies: [], medications: [], notes: '',
    email: '', username: '', createdAt: '',
  });

  // ─── 饮食偏好状态（对齐 USER.md）───
  const [preferences, setPreferences] = useState({
    favoriteFoods: [], dislikedFoods: [], dietaryRestrictions: [],
    tastePreference: '', dietStyle: '',
    stapleFoods: [], proteinSources: [], vegetables: [],
    primaryGoal: '', targetWeight: '', goalTimeline: '',
    dailyCalorieTarget: 2000,
    proteinTarget: '', carbsTarget: '', fatTarget: '',
    mealsPerDay: 3, hasBreakfast: true, commonQuestions: [],
  });

  // ─── UI状态 ───
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [msg, setMsg] = useState(null);

  const loadData = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      const result = await getProfile(token);

      if (result.profile) {
        const p = result.profile;
        setProfile({
          name: p.name || '',
          nickname: p.nickname || '',
          gender: p.gender || '',
          birthYear: p.birthYear || '',
          height: p.height || '',
          weight: p.weight || '',
          bmi: p.bmi || null,
          age: p.age || '',
          conditions: p.conditions || [],
          allergies: p.allergies || [],
          medications: p.medications || [],
          notes: p.notes || '',
          email: p.email || '',
          username: p.username || '',
          createdAt: p.createdAt || '',
        });
      }

      if (result.preferences) {
        const q = result.preferences;
        setPreferences({
          favoriteFoods: q.favoriteFoods || [],
          dislikedFoods: q.dislikedFoods || [],
          dietaryRestrictions: q.dietaryRestrictions || [],
          tastePreference: q.tastePreference || '',
          dietStyle: q.dietStyle || '',
          stapleFoods: q.stapleFoods || [],
          proteinSources: q.proteinSources || [],
          vegetables: q.vegetables || [],
          primaryGoal: q.primaryGoal || '',
          targetWeight: q.targetWeight || '',
          goalTimeline: q.goalTimeline || '',
          dailyCalorieTarget: q.dailyCalorieTarget || 2000,
          proteinTarget: q.proteinTarget || '',
          carbsTarget: q.carbsTarget || '',
          fatTarget: q.fatTarget || '',
          mealsPerDay: q.mealsPerDay ?? 3,
          hasBreakfast: q.hasBreakfast !== false,
          commonQuestions: q.commonQuestions || [],
        });
      }
    } catch (err) {
      setError(err.message || '加载失败');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => { loadData(); }, [loadData]);

  // ─── 计算 BMI ───
  const calcBmi = (h, w) => {
    const nh = Number(h), nw = Number(w);
    if (nh > 0 && nw > 0) return Math.round((nw / ((nh / 100) ** 2)) * 10) / 10;
    return null;
  };

  // ─── 统一保存 ───
  const handleSave = async () => {
    setSaving(true);
    setMsg(null);
    try {
      const profilePayload = { ...profile };
      // 如果输入了出生年份，自动算 age
      if (profilePayload.birthYear && !profilePayload.age) {
        profilePayload.age = new Date().getFullYear() - Number(profilePayload.birthYear);
      }
      const bmi = calcBmi(profile.height, profile.weight);
      profilePayload.bmi = bmi;

      const prefsPayload = { ...preferences };
      // 转换数值
      if (prefsPayload.targetWeight !== '' && prefsPayload.targetWeight !== null) {
        prefsPayload.targetWeight = Number(prefsPayload.targetWeight);
      }
      if (prefsPayload.dailyCalorieTarget !== '' && prefsPayload.dailyCalorieTarget !== null) {
        prefsPayload.dailyCalorieTarget = Number(prefsPayload.dailyCalorieTarget);
      }
      if (prefsPayload.mealsPerDay !== '' && prefsPayload.mealsPerDay !== null) {
        prefsPayload.mealsPerDay = Number(prefsPayload.mealsPerDay);
      }
      if (prefsPayload.proteinTarget !== '' && prefsPayload.proteinTarget !== null) {
        prefsPayload.proteinTarget = Number(prefsPayload.proteinTarget);
      }
      if (prefsPayload.carbsTarget !== '' && prefsPayload.carbsTarget !== null) {
        prefsPayload.carbsTarget = Number(prefsPayload.carbsTarget);
      }
      if (prefsPayload.fatTarget !== '' && prefsPayload.fatTarget !== null) {
        prefsPayload.fatTarget = Number(prefsPayload.fatTarget);
      }

      const result = await updateProfile(token, profilePayload, prefsPayload);

      if (result.profile) {
        setProfile(prev => ({ ...prev, ...result.profile }));
      }
      if (result.preferences) {
        setPreferences(prev => ({ ...prev, ...result.preferences }));
      }

      dispatch(refreshUserInfo());
      setMsg({ type: 'success', text: '全部信息已保存，记忆已同步' });
    } catch (err) {
      setMsg({ type: 'error', text: err.message || '保存失败' });
    } finally {
      setSaving(false);
    }
  };

  // ─── 标签操作 ───
  const addTag = (field, value) => {
    const section = field in profile ? 'profile' : 'preferences';
    const setter = section === 'profile' ? setProfile : setPreferences;
    setter(prev => ({ ...prev, [field]: [...prev[field], value] }));
  };
  const removeTag = (field, index) => {
    const section = field in profile ? 'profile' : 'preferences';
    const setter = section === 'profile' ? setProfile : setPreferences;
    setter(prev => ({ ...prev, [field]: prev[field].filter((_, i) => i !== index) }));
  };

  const bmiStatus = (bmi) => {
    if (!bmi) return { label: '', color: '' };
    if (bmi < 18.5) return { label: '偏瘦', color: '#FFA726' };
    if (bmi < 24) return { label: '正常', color: '#43A047' };
    if (bmi < 28) return { label: '偏胖', color: '#FF7043' };
    return { label: '肥胖', color: '#EF5350' };
  };
  const bs = bmiStatus(calcBmi(profile.height, profile.weight));

  const formattedCreatedAt = profile.createdAt
    ? new Date(profile.createdAt).toLocaleDateString('zh-CN', { year: 'numeric', month: 'long', day: 'numeric' })
    : '';

  if (loading) return <div className="profile-page"><div className="pp-loading">加载中...</div></div>;
  if (error) return (
    <div className="profile-page">
      <div className="pp-error"><AlertCircle size={40} /><p>{error}</p><button className="pp-retry-btn" onClick={loadData}>重试</button></div>
    </div>
  );

  return (
    <div className="profile-page">
      <div className="pp-header">
        <h1>个人中心</h1>
        <p>管理您的身份档案与饮食偏好，数据自动同步至记忆系统</p>
        {msg && (
          <div className={`pp-msg pp-msg--${msg.type}`}>
            {msg.type === 'success' ? <CheckCircle size={14} /> : <AlertCircle size={14} />}
            {msg.text}
          </div>
        )}
      </div>

      <div className="pp-content">
        {/* ═══════════════ 模块A：身份档案（对齐 IDENTITY.md）═══════════════ */}
        <div className="pp-card">
          <div className="pp-card-title"><User size={20} /> 身份档案</div>

          <div className="pp-section-label">基本信息</div>
          <div className="pp-row">
            <div className="pp-field"><label><User size={14} /> 用户名</label><input value={profile.username} disabled className="pp-disabled" /></div>
            <div className="pp-field"><label><Mail size={14} /> 邮箱</label><input value={profile.email} disabled className="pp-disabled" /></div>
          </div>
          <div className="pp-row">
            <div className="pp-field"><label>姓名</label>
              <input value={profile.name} onChange={e => setProfile(p => ({ ...p, name: e.target.value }))} placeholder="真实姓名" maxLength={50} />
            </div>
            <div className="pp-field"><label>昵称</label>
              <input value={profile.nickname} onChange={e => setProfile(p => ({ ...p, nickname: e.target.value }))} placeholder="显示名称" maxLength={30} />
            </div>
          </div>
          <div className="pp-row">
            <div className="pp-field"><label>性别</label>
              <select value={profile.gender} onChange={e => setProfile(p => ({ ...p, gender: e.target.value }))}>
                <option value="">未设置</option><option value="male">男</option><option value="female">女</option><option value="other">其他</option>
              </select>
            </div>
            <div className="pp-field"><label><Calendar size={14} /> 出生年份</label>
              <input type="number" value={profile.birthYear} onChange={e => setProfile(p => ({ ...p, birthYear: e.target.value }))} placeholder="如1990" min="1900" max={new Date().getFullYear()} />
            </div>
          </div>
          <div className="pp-row">
            <div className="pp-field"><label><Ruler size={14} /> 身高 (cm)</label>
              <input type="number" value={profile.height} onChange={e => setProfile(p => ({ ...p, height: e.target.value }))} placeholder="50-250" min="50" max="250" step="0.1" />
            </div>
            <div className="pp-field"><label><Weight size={14} /> 体重 (kg)</label>
              <input type="number" value={profile.weight} onChange={e => setProfile(p => ({ ...p, weight: e.target.value }))} placeholder="20-300" min="20" max="300" step="0.1" />
            </div>
          </div>
          <div className="pp-row">
            <div className="pp-field"><label><Activity size={14} /> BMI</label>
              <div className="pp-bmi-display">
                {calcBmi(profile.height, profile.weight) ? (
                  <><span className="pp-bmi-value">{calcBmi(profile.height, profile.weight)}</span>
                    {bs.label && <span className="pp-bmi-status" style={{ background: bs.color }}>{bs.label}</span>}</>
                ) : <span className="pp-bmi-hint">填写身高体重后自动计算</span>}
              </div>
            </div>
            <div className="pp-field"><label><Clock size={14} /> 注册时间</label><input value={formattedCreatedAt} disabled className="pp-disabled" /></div>
          </div>

          <div className="pp-section-label">身体状况</div>
          <TagsInput label="已知疾病/症状" icon={Stethoscope} items={profile.conditions} onAdd={v => addTag('conditions', v)} onRemove={i => removeTag('conditions', i)} placeholder="如：高血压、糖尿病..." />
          <TagsInput label="过敏源" icon={AlertCircle} items={profile.allergies} onAdd={v => addTag('allergies', v)} onRemove={i => removeTag('allergies', i)} placeholder="如：花生、海鲜..." />
          <TagsInput label="正在服用的药物" icon={Pill} items={profile.medications} onAdd={v => addTag('medications', v)} onRemove={i => removeTag('medications', i)} placeholder="如：降压药..." />
          <div className="pp-field">
            <label><FileText size={14} /> 其他注意事项</label>
            <textarea value={profile.notes} onChange={e => setProfile(p => ({ ...p, notes: e.target.value }))} placeholder="其他需要记录的健康信息..." rows={3} maxLength={500} />
          </div>
        </div>

        {/* ═══════════════ 模块B：饮食偏好与目标（对齐 USER.md）═══════════════ */}
        <div className="pp-card">
          <div className="pp-card-title"><Utensils size={20} /> 饮食偏好与目标</div>

          <div className="pp-section-label">饮食偏好</div>
          <TagsInput label="喜欢的食物" icon={Apple} items={preferences.favoriteFoods} onAdd={v => setPreferences(p => ({ ...p, favoriteFoods: [...p.favoriteFoods, v] }))} onRemove={i => setPreferences(p => ({ ...p, favoriteFoods: p.favoriteFoods.filter((_, j) => j !== i) }))} />
          <TagsInput label="不喜欢的食物" icon={AlertCircle} items={preferences.dislikedFoods} onAdd={v => setPreferences(p => ({ ...p, dislikedFoods: [...p.dislikedFoods, v] }))} onRemove={i => setPreferences(p => ({ ...p, dislikedFoods: p.dislikedFoods.filter((_, j) => j !== i) }))} />
          <TagsInput label="饮食禁忌" icon={AlertCircle} items={preferences.dietaryRestrictions} onAdd={v => setPreferences(p => ({ ...p, dietaryRestrictions: [...p.dietaryRestrictions, v] }))} onRemove={i => setPreferences(p => ({ ...p, dietaryRestrictions: p.dietaryRestrictions.filter((_, j) => j !== i) }))} placeholder="如：不吃猪肉、不吃辣..." />
          <div className="pp-row">
            <div className="pp-field"><label>口味偏好</label>
              <select value={preferences.tastePreference} onChange={e => setPreferences(p => ({ ...p, tastePreference: e.target.value }))}>
                <option value="">未设置</option><option value="light">清淡</option><option value="spicy">喜辣</option><option value="sweet">喜甜</option><option value="salty">偏咸</option><option value="sour">喜酸</option>
              </select>
            </div>
            <div className="pp-field"><label><Heart size={14} /> 饮食类型</label>
              <select value={preferences.dietStyle} onChange={e => setPreferences(p => ({ ...p, dietStyle: e.target.value }))}>
                {DIET_TYPES.map(d => <option key={d.value} value={d.value}>{d.label}</option>)}
              </select>
            </div>
          </div>

          <div className="pp-section-label">饮食风格</div>
          <TagsInput label="常吃的主食" icon={ChefHat} items={preferences.stapleFoods} onAdd={v => setPreferences(p => ({ ...p, stapleFoods: [...p.stapleFoods, v] }))} onRemove={i => setPreferences(p => ({ ...p, stapleFoods: p.stapleFoods.filter((_, j) => j !== i) }))} placeholder="如：米饭、面条..." />
          <TagsInput label="常吃的蛋白质来源" icon={Apple} items={preferences.proteinSources} onAdd={v => setPreferences(p => ({ ...p, proteinSources: [...p.proteinSources, v] }))} onRemove={i => setPreferences(p => ({ ...p, proteinSources: p.proteinSources.filter((_, j) => j !== i) }))} placeholder="如：鸡胸肉、鸡蛋..." />
          <TagsInput label="常吃的蔬菜" icon={Leaf} items={preferences.vegetables} onAdd={v => setPreferences(p => ({ ...p, vegetables: [...p.vegetables, v] }))} onRemove={i => setPreferences(p => ({ ...p, vegetables: p.vegetables.filter((_, j) => j !== i) }))} placeholder="如：西兰花、菠菜..." />

          <div className="pp-section-label">健康目标</div>
          <div className="pp-row">
            <div className="pp-field"><label><Target size={14} /> 主要目标</label>
              <select value={preferences.primaryGoal} onChange={e => setPreferences(p => ({ ...p, primaryGoal: e.target.value }))}>
                {GOAL_TYPES.map(g => <option key={g.value} value={g.value}>{g.label}</option>)}
              </select>
            </div>
            <div className="pp-field"><label>目标体重 (kg)</label>
              <input type="number" value={preferences.targetWeight} onChange={e => setPreferences(p => ({ ...p, targetWeight: e.target.value }))} placeholder="可选" min="20" max="300" step="0.1" />
            </div>
          </div>
          <div className="pp-row">
            <div className="pp-field"><label>目标周期</label>
              <input value={preferences.goalTimeline} onChange={e => setPreferences(p => ({ ...p, goalTimeline: e.target.value }))} placeholder="如：3个月内" maxLength={50} />
            </div>
            <div className="pp-field"><label><Goal size={14} /> 每日目标热量 (kcal)</label>
              <input type="number" value={preferences.dailyCalorieTarget} onChange={e => setPreferences(p => ({ ...p, dailyCalorieTarget: e.target.value }))} placeholder="2000" min="500" max="10000" />
            </div>
          </div>

          <div className="pp-section-label">三大营养素目标（可选）</div>
          <div className="pp-row pp-row--triple">
            <div className="pp-field"><label>蛋白质 (g/天)</label>
              <input type="number" value={preferences.proteinTarget} onChange={e => setPreferences(p => ({ ...p, proteinTarget: e.target.value }))} placeholder="0-500" min="0" max="500" />
            </div>
            <div className="pp-field"><label>碳水 (g/天)</label>
              <input type="number" value={preferences.carbsTarget} onChange={e => setPreferences(p => ({ ...p, carbsTarget: e.target.value }))} placeholder="0-1000" min="0" max="1000" />
            </div>
            <div className="pp-field"><label>脂肪 (g/天)</label>
              <input type="number" value={preferences.fatTarget} onChange={e => setPreferences(p => ({ ...p, fatTarget: e.target.value }))} placeholder="0-300" min="0" max="300" />
            </div>
          </div>

          <div className="pp-section-label">饮食规律</div>
          <div className="pp-row">
            <div className="pp-field"><label><Coffee size={14} /> 每日餐次</label>
              <input type="number" value={preferences.mealsPerDay} onChange={e => setPreferences(p => ({ ...p, mealsPerDay: Math.max(1, Math.min(8, Number(e.target.value) || 3)) }))} min="1" max="8" />
            </div>
            <div className="pp-field"><label>是否吃早餐</label>
              <label className="pp-checkbox-label">
                <input type="checkbox" checked={preferences.hasBreakfast} onChange={e => setPreferences(p => ({ ...p, hasBreakfast: e.target.checked }))} />
                <span>每天吃早餐</span>
              </label>
            </div>
          </div>
          <TagsInput label="最常问的饮食问题" icon={Target} items={preferences.commonQuestions} onAdd={v => setPreferences(p => ({ ...p, commonQuestions: [...p.commonQuestions, v] }))} onRemove={i => setPreferences(p => ({ ...p, commonQuestions: p.commonQuestions.filter((_, j) => j !== i) }))} placeholder="如：如何减脂？吃什么增肌？" />
        </div>

        {/* ═══════════════ 保存按钮 ═══════════════ */}
        <div className="pp-save-bar">
          <button className="pp-save-btn" onClick={handleSave} disabled={saving}>
            <Save size={18} /> {saving ? '保存中...' : '保存全部信息'}
          </button>
        </div>
      </div>
    </div>
  );
}

export default ProfilePage;