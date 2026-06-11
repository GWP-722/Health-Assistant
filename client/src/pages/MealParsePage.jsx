/**
 * MealParsePage 外卖订单解析页面
 *
 * 完整业务流程：
 * 用户上传截图 → 调用后端解析接口 → 展示结构化菜品 → 手动修正 → 批量保存
 */

import { useState } from 'react';
import { useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import { AlertCircle, CheckCircle2, ArrowLeft } from 'lucide-react';
import ReceiptUploader from '../components/meal/ReceiptUploader.jsx';
import ParseResultPreview from '../components/meal/ParseResultPreview.jsx';
import { parseReceipt, saveDishes } from '../services/mealService.js';
import './MealParsePage.css';

export default function MealParsePage() {
  const navigate = useNavigate();
  const { token } = useSelector((s) => s.auth);

  const [dishes, setDishes] = useState(null);
  const [isParsing, setIsParsing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [parseError, setParseError] = useState(null);
  const [saveError, setSaveError] = useState(null);
  const [saveSuccess, setSaveSuccess] = useState(null);

  /**
   * 处理订单截图解析
   */
  async function handleParse(imageBase64) {
    setParseError(null);
    setIsParsing(true);
    setDishes(null);

    try {
      const result = await parseReceipt(imageBase64);

      if (!result.success) {
        setParseError(result.message || '解析失败');
        return;
      }

      const parsedDishes = result.data?.dishes || [];
      if (parsedDishes.length === 0) {
        setParseError('未能识别到菜品信息，请确认是外卖订单截图');
        return;
      }

      setDishes(parsedDishes);

    } catch (err) {
      const msg = err.response?.data?.message || err.message || '解析失败，请检查网络连接';
      setParseError(msg);
    } finally {
      setIsParsing(false);
    }
  }

  /**
   * 批量保存菜品到饮食日志
   */
  async function handleSave(mealDate, mealType) {
    if (!dishes || dishes.length === 0) return;

    setSaveError(null);
    setSaveSuccess(null);
    setIsSaving(true);

    try {
      const result = await saveDishes(dishes, mealDate, mealType);

      if (result.success) {
        setSaveSuccess(result.message || `成功保存 ${result.data?.savedCount || dishes.length} 条记录`);
        // 2秒后可跳转到饮食日志页
        setTimeout(() => {
          navigate('/diet-log');
        }, 2000);
      } else {
        setSaveError(result.message || '保存失败');
      }

    } catch (err) {
      const msg = err.response?.data?.message || err.message || '保存失败，请重试';
      setSaveError(msg);
    } finally {
      setIsSaving(false);
    }
  }

  /**
   * 表格数据变更回调
   */
  function handleDishesChange(updatedDishes) {
    setDishes(updatedDishes);
  }

  /**
   * 新增一条空白菜品
   */
  function handleAddDish() {
    const newDish = {
      name: '新菜品',
      quantity: '1份',
      price: '',
      calories: 0,
      protein: 0,
      carbs: 0,
      fat: 0,
      confidence: 100,
    };
    setDishes(prev => [...(prev || []), newDish]);
  }

  /**
   * 删除指定菜品
   */
  function handleDeleteDish(index) {
    setDishes(prev => prev.filter((_, i) => i !== index));
  }

  return (
    <div className="meal-parse-page">
      {/* 页面标题 */}
      <div className="meal-header">
        <button className="meal-back-btn" onClick={() => navigate(-1)}>
          <ArrowLeft size={18} />
        </button>
        <div>
          <h2 className="meal-title">外卖订单解析</h2>
          <p className="meal-subtitle">上传美团/饿了么订单截图，自动识别菜品并录入饮食日志</p>
        </div>
      </div>

      <div className="meal-body">
        {/* 步骤 1: 上传与解析 */}
        <section className="meal-section">
          <ReceiptUploader onParse={handleParse} isParsing={isParsing} />

          {parseError && (
            <div className="meal-error">
              <AlertCircle size={16} />
              <span>{parseError}</span>
            </div>
          )}
        </section>

        {/* 步骤 2: 解析结果预览与编辑 */}
        {(dishes || isParsing) && (
          <section className="meal-section">
            <div className="section-label">
              <span className="section-step">步骤 2</span>
              确认与修正
            </div>

            {isParsing ? (
              <div className="meal-loading-card">
                <div className="parsing-animation">
                  <div className="parsing-dot" />
                  <div className="parsing-dot" />
                  <div className="parsing-dot" />
                </div>
                <p>AI 正在分析订单内容，请稍候...</p>
              </div>
            ) : dishes && dishes.length > 0 ? (
              <ParseResultPreview
                dishes={dishes}
                onChange={handleDishesChange}
                onSave={handleSave}
                onAddDish={handleAddDish}
                onDeleteDish={handleDeleteDish}
                isSaving={isSaving}
                saveError={saveError}
              />
            ) : null}
          </section>
        )}

        {/* 保存成功提示 */}
        {saveSuccess && (
          <div className="meal-success">
            <CheckCircle2 size={20} />
            <span>{saveSuccess}</span>
          </div>
        )}
      </div>
    </div>
  );
}
