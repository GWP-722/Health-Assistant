/**
 * RecipeGeneratorPage 食材转食谱生成器页面
 *
 * 支持文本输入 / 图片识别两种方式录入食材
 * 结合用户营养目标、饮食偏好，由AI生成结构化食谱
 * 支持一键添加到饮食日志
 */

import { useState, useRef, useCallback, useEffect } from 'react';
import { useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import {
  Sparkles, Camera, FileText, Upload, X, Plus, PlusCircle,
  Utensils, Clock, Flame, AlertCircle, CheckCircle2, Loader2,
  Dumbbell, Scale, Apple, Wheat, Beef, Fish
} from 'lucide-react';
import {
  generateRecipe, recognizeIngredients, addRecipeToLog
} from '../services/recipeService.js';
import './RecipeGeneratorPage.css';

const GOAL_MAP = {
  weight_loss: '减脂',
  muscle_gain: '增肌',
  balanced: '均衡饮食',
};

const DIFFICULTY_COLOR = {
  '简单': '#4CAF50',
  '中等': '#FF9800',
  '困难': '#F44336',
};

export default function RecipeGeneratorPage() {
  const navigate = useNavigate();
  const { token } = useSelector((s) => s.auth);

  // 输入模式
  const [inputMode, setInputMode] = useState('text');

  // 文本模式状态
  const [textInput, setTextInput] = useState('');

  // 图片模式状态
  const [imagePreview, setImagePreview] = useState(null);
  const [isRecognizing, setIsRecognizing] = useState(false);
  const [recognizeMsg, setRecognizeMsg] = useState('');
  const fileInputRef = useRef(null);

  // 共同状态：食材列表
  const [ingredients, setIngredients] = useState([]);
  const [newIngredient, setNewIngredient] = useState('');

  // 配置
  const [goal, setGoal] = useState('balanced');
  const [preference, setPreference] = useState('');
  const [mealType, setMealType] = useState('午餐');
  const [mealDate, setMealDate] = useState(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  });

  // 生成状态
  const [isGenerating, setIsGenerating] = useState(false);
  const [recipes, setRecipes] = useState(null);
  const [genError, setGenError] = useState('');

  // 一键添加状态
  const [addingIndex, setAddingIndex] = useState(null);
  const [addMsg, setAddMsg] = useState('');

  /* ═══════════════════════════════════════════════
     文本输入：拆分食材
     ═══════════════════════════════════════════════ */
  const parseTextIngredients = useCallback(() => {
    const raw = textInput.trim();
    if (!raw) return;
    const items = raw
      .split(/[,，、\n]+/)
      .map(s => s.trim())
      .filter(Boolean);
    const unique = [...new Set(items)];
    setIngredients(unique);
  }, [textInput]);

  /* ═══════════════════════════════════════════════
     图片识别
     ═══════════════════════════════════════════════ */
  function handleFileSelect(file) {
    if (!file.type.startsWith('image/')) return;
    if (file.size > 10 * 1024 * 1024) {
      setRecognizeMsg('图片文件不能超过10MB');
      return;
    }
    const reader = new FileReader();
    reader.onload = (e) => setImagePreview(e.target.result);
    reader.readAsDataURL(file);
  }

  function handleFileChange(e) {
    const file = e.target.files?.[0];
    if (file) handleFileSelect(file);
    e.target.value = '';
  }

  const handlePaste = useCallback((e) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (const item of items) {
      if (item.type.startsWith('image/')) {
        handleFileSelect(item.getAsFile());
        break;
      }
    }
  }, []);

  async function handleRecognize() {
    if (!imagePreview) return;
    setIsRecognizing(true);
    setRecognizeMsg('');
    setGenError('');
    try {
      const res = await recognizeIngredients(imagePreview);
      if (res.success && res.data?.ingredients?.length > 0) {
        setIngredients(prev => {
          const merged = [...new Set([...prev, ...res.data.ingredients])];
          return merged;
        });
        setRecognizeMsg(res.data.message || `识别到 ${res.data.ingredients.length} 种食材`);
      } else {
        setRecognizeMsg(res.data?.message || '未识别到食材');
      }
    } catch (err) {
      setRecognizeMsg('识别失败：' + (err.response?.data?.message || err.message));
    } finally {
      setIsRecognizing(false);
    }
  }

  function clearImage() {
    setImagePreview(null);
    setRecognizeMsg('');
  }

  /* ═══════════════════════════════════════════════
     食材管理
     ═══════════════════════════════════════════════ */
  function addIngredient() {
    const item = newIngredient.trim();
    if (!item) return;
    if (ingredients.includes(item)) return;
    setIngredients(prev => [...prev, item]);
    setNewIngredient('');
  }

  function removeIngredient(index) {
    setIngredients(prev => prev.filter((_, i) => i !== index));
  }

  /* ═══════════════════════════════════════════════
     生成食谱
     ═══════════════════════════════════════════════ */
  async function handleGenerate() {
    if (ingredients.length === 0) {
      setGenError('请先添加至少一种食材');
      return;
    }
    setIsGenerating(true);
    setGenError('');
    setRecipes(null);
    setAddMsg('');

    try {
      const res = await generateRecipe(ingredients, goal, preference);
      if (res.success && res.data?.recipes?.length > 0) {
        setRecipes(res.data.recipes);
      } else {
        setGenError(res.message || '食谱生成失败，请重试');
      }
    } catch (err) {
      setGenError(err.response?.data?.message || err.message || '生成失败，请检查网络连接');
    } finally {
      setIsGenerating(false);
    }
  }

  /* ═══════════════════════════════════════════════
     一键添加到饮食日志
     ═══════════════════════════════════════════════ */
  async function handleAddToLog(recipe, index) {
    setAddingIndex(index);
    setAddMsg('');
    try {
      const res = await addRecipeToLog(recipe, mealDate, mealType);
      setAddMsg(res.message || '已添加');
      setTimeout(() => setAddMsg(''), 3000);
    } catch (err) {
      setAddMsg('添加失败：' + (err.response?.data?.message || err.message));
    } finally {
      setAddingIndex(null);
    }
  }

  return (
    <div className="recipe-page" onPaste={handlePaste} tabIndex={0}>
      {/* 页面标题 */}
      <div className="recipe-header">
        <div>
          <h2 className="recipe-title">
            <Utensils size={24} /> 食材转食谱
          </h2>
          <p className="recipe-subtitle">输入现有食材，AI 智能生成健康食谱</p>
        </div>
      </div>

      <div className="recipe-body">
        {/* ── 输入模式切换 ── */}
        <div className="recipe-tabs">
          <button
            className={`recipe-tab ${inputMode === 'text' ? 'recipe-tab--active' : ''}`}
            onClick={() => setInputMode('text')}
          >
            <FileText size={16} /> 文本输入
          </button>
          <button
            className={`recipe-tab ${inputMode === 'image' ? 'recipe-tab--active' : ''}`}
            onClick={() => setInputMode('image')}
          >
            <Camera size={16} /> 图片识别
          </button>
        </div>

        {/* ── 文本输入区 ── */}
        {inputMode === 'text' && (
          <div className="recipe-text-area">
            <textarea
              className="recipe-textarea"
              value={textInput}
              onChange={(e) => setTextInput(e.target.value)}
              placeholder="输入你手头的食材，用逗号、顿号或换行分隔&#10;例如：鸡胸肉、西兰花、胡萝卜、鸡蛋"
              rows={4}
            />
            <button className="recipe-parse-btn" onClick={parseTextIngredients}>
              <Sparkles size={14} /> 解析食材
            </button>
          </div>
        )}

        {/* ── 图片识别区 ── */}
        {inputMode === 'image' && (
          <div className="recipe-image-area">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              onChange={handleFileChange}
              className="upload-file-input"
            />
            {!imagePreview ? (
              <div className="recipe-upload-zone" onClick={() => fileInputRef.current?.click()}>
                <Camera size={32} />
                <p>点击拍照或选择食材图片</p>
                <span className="recipe-upload-hint">支持米、面、菜、肉、鱼等常见食材识别</span>
              </div>
            ) : (
              <div className="recipe-preview-wrap">
                <img src={imagePreview} alt="食材预览" className="recipe-preview-img" />
                {!isRecognizing && (
                  <button className="recipe-preview-remove" onClick={clearImage}>
                    <X size={16} />
                  </button>
                )}
              </div>
            )}
            {imagePreview && (
              <div className="recipe-image-actions">
                <button
                  className="recipe-recognize-btn"
                  onClick={handleRecognize}
                  disabled={isRecognizing}
                >
                  {isRecognizing ? (
                    <><Loader2 size={14} className="spin" /> 识别中...</>
                  ) : (
                    <><Sparkles size={14} /> 识别食材</>
                  )}
                </button>
                <button className="recipe-change-btn" onClick={clearImage} disabled={isRecognizing}>
                  换图
                </button>
              </div>
            )}
            {recognizeMsg && (
              <p className={`recipe-recognize-msg ${recognizeMsg.includes('失败') ? 'error' : ''}`}>
                {recognizeMsg}
              </p>
            )}
          </div>
        )}

        {/* ── 食材标签列表 ── */}
        {ingredients.length > 0 && (
          <div className="recipe-ingredients-section">
            <div className="recipe-ingredients-header">
              <span className="recipe-ingredients-label">已添加食材 ({ingredients.length})</span>
              <button className="recipe-clear-all" onClick={() => setIngredients([])}>
                清空全部
              </button>
            </div>
            <div className="recipe-ingredients-tags">
              {ingredients.map((ing, i) => (
                <span key={i} className="recipe-ingredient-tag">
                  {ing}
                  <button onClick={() => removeIngredient(i)}><X size={12} /></button>
                </span>
              ))}
            </div>
            <div className="recipe-add-ingredient-row">
              <input
                className="recipe-ingredient-input"
                value={newIngredient}
                onChange={(e) => setNewIngredient(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') addIngredient(); }}
                placeholder="手动添加食材..."
              />
              <button className="recipe-ingredient-add-btn" onClick={addIngredient}>
                <Plus size={14} /> 添加
              </button>
            </div>
          </div>
        )}

        {/* ── 配置区 ── */}
        {ingredients.length > 0 && (
          <div className="recipe-config">
            <div className="recipe-config-row">
              <div className="recipe-config-item">
                <label>营养目标</label>
                <select value={goal} onChange={(e) => setGoal(e.target.value)}>
                  <option value="balanced">均衡饮食</option>
                  <option value="weight_loss">减脂</option>
                  <option value="muscle">增肌</option>
                </select>
              </div>
              <div className="recipe-config-item">
                <label>餐次</label>
                <div className="meal-type-btns">
                  {['早餐', '午餐', '晚餐', '加餐'].map(t => (
                    <button
                      key={t}
                      className={`meal-type-btn ${mealType === t ? 'meal-type-btn--active' : ''}`}
                      onClick={() => setMealType(t)}
                    >
                      {t}
                    </button>
                  ))}
                </div>
              </div>
              <div className="recipe-config-item">
                <label>日期</label>
                <input
                  type="date"
                  value={mealDate}
                  onChange={(e) => setMealDate(e.target.value)}
                  className="recipe-date-input"
                />
              </div>
            </div>
            <div className="recipe-config-row">
              <div className="recipe-config-item recipe-config-item--grow">
                <label>饮食偏好 / 特殊要求（可选）</label>
                <input
                  type="text"
                  className="recipe-pref-input"
                  value={preference}
                  onChange={(e) => setPreference(e.target.value)}
                  placeholder="例如：清淡少油、不要辣椒、低GI、高蛋白..."
                />
              </div>
            </div>

            <button
              className="recipe-generate-btn"
              onClick={handleGenerate}
              disabled={isGenerating || ingredients.length === 0}
            >
              {isGenerating ? (
                <><Loader2 size={18} className="spin" /> AI正在生成食谱...</>
              ) : (
                <><Sparkles size={18} /> 生成食谱</>
              )}
            </button>

            {genError && (
              <div className="recipe-error">
                <AlertCircle size={16} /> {genError}
              </div>
            )}
          </div>
        )}

        {/* ── 食谱结果 ── */}
        {isGenerating && (
          <div className="recipe-loading">
            <div className="recipe-loading-dots">
              <span /><span /><span />
            </div>
            <p>AI正在根据您的食材和偏好生成食谱...</p>
          </div>
        )}

        {recipes && !isGenerating && (
          <div className="recipe-results">
            <h3 className="recipe-results-title">
              为您生成了 {recipes.length} 款食谱
            </h3>

            <div className="recipe-cards">
              {recipes.map((recipe, idx) => (
                <div key={idx} className="recipe-card">
                  <div className="recipe-card-header">
                    <h4 className="recipe-card-name">{recipe.name}</h4>
                    <div className="recipe-card-tags">
                      <span
                        className="recipe-difficulty"
                        style={{ background: DIFFICULTY_COLOR[recipe.difficulty] || '#999' }}
                      >
                        {recipe.difficulty || '中等'}
                      </span>
                      <span className="recipe-time">
                        <Clock size={12} /> {recipe.time || '约30分钟'}
                      </span>
                      <span className="recipe-cal">
                        <Flame size={12} /> {recipe.calories || 0} kcal
                      </span>
                    </div>
                  </div>

                  <div className="recipe-card-body">
                    <div className="recipe-section">
                      <h5>用料</h5>
                      <p>{recipe.ingredients}</p>
                    </div>
                    <div className="recipe-section">
                      <h5>步骤</h5>
                      <p className="recipe-steps">{recipe.steps}</p>
                    </div>
                    <div className="recipe-section">
                      <h5>营养成分</h5>
                      <div className="recipe-nutrients">
                        <span title="蛋白质"><Beef size={14} /> 蛋白质 {recipe.nutrients?.protein || 0}g</span>
                        <span title="碳水"><Wheat size={14} /> 碳水 {recipe.nutrients?.carbs || 0}g</span>
                        <span title="脂肪"><Fish size={14} /> 脂肪 {recipe.nutrients?.fat || 0}g</span>
                      </div>
                    </div>
                  </div>

                  <div className="recipe-card-footer">
                    <button
                      className="recipe-add-btn"
                      onClick={() => handleAddToLog(recipe, idx)}
                      disabled={addingIndex === idx}
                    >
                      {addingIndex === idx ? (
                        <><Loader2 size={14} className="spin" /> 添加中</>
                      ) : (
                        <><PlusCircle size={14} /> 加入饮食记录</>
                      )}
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {addMsg && (
              <div className={`recipe-add-msg ${addMsg.includes('失败') ? 'error' : ''}`}>
                {addMsg.includes('失败') ? <AlertCircle size={16} /> : <CheckCircle2 size={16} />}
                {addMsg}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
