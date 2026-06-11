/**
 * ParseResultPreview 解析结果预览组件
 *
 * 以表格形式展示解析出的菜品列表
 * 支持手动编辑、单条删除、新增菜品、确认批量保存
 */

import { useState } from 'react';
import { Edit3, Trash2, Plus, Save, AlertCircle } from 'lucide-react';
import './ParseResultPreview.css';

function EditableCell({ value, onChange, type = 'text', className = '' }) {
  const [editing, setEditing] = useState(false);
  const [editValue, setEditValue] = useState(value ?? '');
  const displayValue = editing ? editValue : (value ?? '');

  if (!editing) {
    return (
      <span
        className={`editable-cell ${className}`}
        onClick={() => {
          setEditValue(value ?? '');
          setEditing(true);
        }}
        title="点击编辑"
      >
        {value !== undefined && value !== null && value !== '' ? String(value) : '—'}
      </span>
    );
  }

  return (
    <input
      type={type}
      className={`editable-input ${className}`}
      value={editValue}
      onChange={(e) => setEditValue(e.target.value)}
      onBlur={() => {
        onChange(type === 'number' ? Number(editValue) : editValue);
        setEditing(false);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          onChange(type === 'number' ? Number(editValue) : editValue);
          setEditing(false);
        }
        if (e.key === 'Escape') {
          setEditing(false);
        }
      }}
      autoFocus
    />
  );
}

export default function ParseResultPreview({
  dishes,
  onChange,
  onSave,
  onAddDish,
  onDeleteDish,
  isSaving,
  saveError,
}) {
  const [selectedDate, setSelectedDate] = useState(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  });
  const [mealType, setMealType] = useState('午餐');

  if (!dishes || dishes.length === 0) {
    return (
      <div className="parse-empty">
        <AlertCircle size={24} />
        <p>暂无解析结果</p>
      </div>
    );
  }

  const totalCalories = dishes.reduce((sum, d) => sum + (Number(d.calories) || 0), 0);
  const totalProtein = dishes.reduce((sum, d) => sum + (Number(d.protein) || 0), 0);
  const totalCarbs = dishes.reduce((sum, d) => sum + (Number(d.carbs) || 0), 0);
  const totalFat = dishes.reduce((sum, d) => sum + (Number(d.fat) || 0), 0);

  function updateField(index, field, value) {
    const updated = [...dishes];
    updated[index] = { ...updated[index], [field]: value };
    onChange?.(updated);
  }

  const mealTypes = ['早餐', '午餐', '晚餐', '加餐'];

  return (
    <div className="parse-result">
      <div className="parse-result-header">
        <h3 className="parse-result-title">识别结果 ({dishes.length} 道菜品)</h3>
        <button className="add-dish-btn" onClick={onAddDish}>
          <Plus size={14} /> 添加菜品
        </button>
      </div>

      <div className="parse-table-wrap">
        <table className="parse-table">
          <thead>
            <tr>
              <th className="col-name">菜品名称</th>
              <th className="col-qty">数量</th>
              <th className="col-price">价格</th>
              <th className="col-macro">热量(kcal)</th>
              <th className="col-macro">蛋白质(g)</th>
              <th className="col-macro">碳水(g)</th>
              <th className="col-macro">脂肪(g)</th>
              <th className="col-action">操作</th>
            </tr>
          </thead>
          <tbody>
            {dishes.map((dish, idx) => (
              <tr key={idx}>
                <td>
                  <EditableCell
                    value={dish.name}
                    onChange={(v) => updateField(idx, 'name', v)}
                  />
                </td>
                <td>
                  <EditableCell
                    value={dish.quantity}
                    onChange={(v) => updateField(idx, 'quantity', v)}
                  />
                </td>
                <td>
                  <EditableCell
                    value={dish.price}
                    onChange={(v) => updateField(idx, 'price', v)}
                  />
                </td>
                <td>
                  <EditableCell
                    type="number"
                    value={dish.calories}
                    onChange={(v) => updateField(idx, 'calories', v)}
                    className="cell-number"
                  />
                </td>
                <td>
                  <EditableCell
                    type="number"
                    value={dish.protein}
                    onChange={(v) => updateField(idx, 'protein', v)}
                    className="cell-number"
                  />
                </td>
                <td>
                  <EditableCell
                    type="number"
                    value={dish.carbs}
                    onChange={(v) => updateField(idx, 'carbs', v)}
                    className="cell-number"
                  />
                </td>
                <td>
                  <EditableCell
                    type="number"
                    value={dish.fat}
                    onChange={(v) => updateField(idx, 'fat', v)}
                    className="cell-number"
                  />
                </td>
                <td>
                  <button
                    className="row-delete-btn"
                    onClick={() => onDeleteDish?.(idx)}
                    title="删除此菜品"
                  >
                    <Trash2 size={14} />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="total-row">
              <td colSpan={3}>合计</td>
              <td>{totalCalories} kcal</td>
              <td>{Math.round(totalProtein * 10) / 10}g</td>
              <td>{Math.round(totalCarbs * 10) / 10}g</td>
              <td>{Math.round(totalFat * 10) / 10}g</td>
              <td></td>
            </tr>
          </tfoot>
        </table>
      </div>

      {saveError && (
        <div className="save-error">
          <AlertCircle size={14} />
          <span>{saveError}</span>
        </div>
      )}

      <div className="save-section">
        <div className="save-options">
          <div className="save-option">
            <label>就餐日期</label>
            <input
              type="date"
              className="save-date-input"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
            />
          </div>
          <div className="save-option">
            <label>餐次</label>
            <div className="meal-type-btns">
              {mealTypes.map(t => (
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
        </div>

        <button
          className="save-btn"
          onClick={() => onSave(selectedDate, mealType)}
          disabled={isSaving}
        >
          <Save size={16} />
          {isSaving ? '保存中...' : `确认保存 (${dishes.length}条记录)`}
        </button>
      </div>
    </div>
  );
}
