import { useState } from 'react';
import { useSelector } from 'react-redux';
import { Utensils, X, Sparkles } from 'lucide-react';
import { estimateDietNutrition } from '../../services/dietLogService.js';
import ImageRecognitionButton from './ImageRecognitionButton.jsx';
import './DietLogForm.css';

function DietLogForm({ date, onSubmit, onClose }) {
  const { token } = useSelector(s => s.auth);
  const todayStr = (() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  })();
  const [formData, setFormData] = useState({
    mealDate: date || todayStr,
    mealType: '早餐',
    foodName: '',
    quantity: '',
    calories: '',
    protein: '',
    carbs: '',
    fat: '',
    notes: '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [estimating, setEstimating] = useState(false);
  const [formError, setFormError] = useState(null);

  const handleChange = (field, value) => {
    setFormData(prev => ({ ...prev, [field]: value }));
  };

  const handleAIEstimate = async () => {
    if (!formData.foodName.trim()) return;

    setEstimating(true);
    try {
      const result = await estimateDietNutrition(token, {
        foodName: formData.foodName.trim(),
        quantity: formData.quantity || '一份',
        mealType: formData.mealType,
      });

      setFormData(prev => ({
        ...prev,
        calories: String(Math.round(result.calories || 0)),
        protein: result.protein ? String(result.protein) : '',
        carbs: result.carbs ? String(result.carbs) : '',
        fat: result.fat ? String(result.fat) : '',
        notes: result.notes || prev.notes,
      }));
    } catch (err) {
      alert('AI 估算失败：' + (err.message || '请稍后重试，或手动填写'));
    } finally {
      setEstimating(false);
    }
  };

  const handleImageResult = (imageResult) => {
    setFormData(prev => ({
      ...prev,
      foodName: imageResult.foodName || prev.foodName,
      calories: imageResult.calories ? String(imageResult.calories) : prev.calories,
      protein: imageResult.protein ? String(imageResult.protein) : prev.protein,
      carbs: imageResult.carbs ? String(imageResult.carbs) : prev.carbs,
      fat: imageResult.fat ? String(imageResult.fat) : prev.fat,
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError(null);

    if (!formData.foodName.trim()) {
      setFormError('请输入食物名称');
      return;
    }
    if (!formData.calories || Number(formData.calories) <= 0) {
      setFormError('请输入有效的热量值（大于 0）');
      return;
    }
    if (!formData.mealDate) {
      setFormError('请选择日期');
      return;
    }

    setSubmitting(true);
    try {
      await onSubmit({
        mealDate: formData.mealDate,
        mealType: formData.mealType,
        foodName: formData.foodName.trim(),
        quantity: formData.quantity.trim(),
        calories: Math.round(Number(formData.calories)),
        protein: formData.protein ? Number(formData.protein) : 0,
        carbs: formData.carbs ? Number(formData.carbs) : 0,
        fat: formData.fat ? Number(formData.fat) : 0,
        notes: formData.notes.trim(),
        source: 'manual',
      });
    } catch (err) {
      setFormError(err.message || '提交失败，请稍后重试');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="diet-form-overlay" onClick={onClose}>
      <form className="diet-form" onClick={e => e.stopPropagation()} onSubmit={handleSubmit}>
        <div className="diet-form-header">
          <div className="diet-form-header-left">
            <Utensils size={20} />
            <h3>新增饮食记录</h3>
          </div>
          <button type="button" className="diet-form-close" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        <div className="diet-form-body">
          {formError && (
            <div className="diet-form-error">{formError}</div>
          )}
          <div className="diet-form-row diet-form-row--split">
            <div className="diet-form-group">
              <label className="diet-form-label">日期</label>
              <input
                type="date"
                className="diet-form-input"
                value={formData.mealDate}
                max={todayStr}
                onChange={e => handleChange('mealDate', e.target.value)}
                required
              />
            </div>
            <div className="diet-form-group">
              <label className="diet-form-label">餐次</label>
              <select
                className="diet-form-input"
                value={formData.mealType}
                onChange={e => handleChange('mealType', e.target.value)}
                required
              >
                <option value="早餐">🌅 早餐</option>
                <option value="午餐">☀️ 午餐</option>
                <option value="晚餐">🌙 晚餐</option>
                <option value="加餐">🍎 加餐</option>
              </select>
            </div>
          </div>

          <div className="diet-form-group">
            <label className="diet-form-label">食物名称 <span className="diet-form-required">*</span></label>
            <div className="diet-form-food-row">
              <input
                type="text"
                className="diet-form-input"
                placeholder="例如：水煮蛋、鸡胸肉"
                value={formData.foodName}
                onChange={e => handleChange('foodName', e.target.value)}
                required
                maxLength={100}
              />
              <input
                type="text"
                className="diet-form-input diet-form-input--qty"
                placeholder="份量，如300克"
                value={formData.quantity}
                onChange={e => handleChange('quantity', e.target.value)}
                maxLength={50}
              />
              <button
                type="button"
                className="diet-form-ai-btn"
                onClick={handleAIEstimate}
                disabled={estimating || !formData.foodName.trim()}
                title="AI 智能估算热量和营养"
              >
                <Sparkles size={16} />
                <span>{estimating ? '估算中...' : 'AI 估算'}</span>
              </button>
            </div>
            <span className="diet-form-hint">输入食物名称和份量后，点击「AI 估算」自动填写营养数据</span>
            <ImageRecognitionButton date={date} onResult={handleImageResult} />
          </div>

          <div className="diet-form-row diet-form-row--quad">
            <div className="diet-form-group">
              <label className="diet-form-label">热量 (kcal) <span className="diet-form-required">*</span></label>
              <input
                type="number"
                className="diet-form-input"
                placeholder="点击 AI 估算"
                value={formData.calories}
                onChange={e => handleChange('calories', e.target.value)}
                required
                min="0"
                step="1"
              />
            </div>
            <div className="diet-form-group">
              <label className="diet-form-label">蛋白质 (g)</label>
              <input
                type="number"
                className="diet-form-input"
                placeholder="点击 AI 估算"
                value={formData.protein}
                onChange={e => handleChange('protein', e.target.value)}
                min="0"
                step="0.1"
              />
            </div>
            <div className="diet-form-group">
              <label className="diet-form-label">碳水 (g)</label>
              <input
                type="number"
                className="diet-form-input"
                placeholder="点击 AI 估算"
                value={formData.carbs}
                onChange={e => handleChange('carbs', e.target.value)}
                min="0"
                step="0.1"
              />
            </div>
            <div className="diet-form-group">
              <label className="diet-form-label">脂肪 (g)</label>
              <input
                type="number"
                className="diet-form-input"
                placeholder="点击 AI 估算"
                value={formData.fat}
                onChange={e => handleChange('fat', e.target.value)}
                min="0"
                step="0.1"
              />
            </div>
          </div>

          <div className="diet-form-group">
            <label className="diet-form-label">备注</label>
            <textarea
              className="diet-form-input diet-form-textarea"
              placeholder="例如：少油少盐、七分饱"
              value={formData.notes}
              onChange={e => handleChange('notes', e.target.value)}
              maxLength={200}
              rows={2}
            />
          </div>
        </div>

        <div className="diet-form-footer">
          <button type="button" className="diet-form-btn diet-form-btn--cancel" onClick={onClose}>
            取消
          </button>
          <button
            type="submit"
            className="diet-form-btn diet-form-btn--submit"
            disabled={submitting || !formData.foodName.trim() || !formData.calories}
          >
            {submitting ? '保存中...' : '保存记录'}
          </button>
        </div>
      </form>
    </div>
  );
}

export default DietLogForm;
