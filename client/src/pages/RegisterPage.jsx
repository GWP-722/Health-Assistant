import { useState, useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Link, useNavigate } from 'react-router-dom';
import { registerUser, clearError } from '../store/authSlice.js';
import './RegisterPage.css';

/**
 * 注册页组件
 *
 * 注册成功后自动登录并跳转到主对话界面
 */
function RegisterPage() {
  const dispatch = useDispatch();
  const navigate = useNavigate();

  const { isAuthenticated, isLoading, error } = useSelector((state) => state.auth);

  const [formData, setFormData] = useState({
    username: '',
    email: '',
    password: '',
    confirmPassword: '',
  });
  const [errors, setErrors] = useState({});

  // 注册（自动登录）成功后跳转
  useEffect(() => {
    if (isAuthenticated) {
      navigate('/', { replace: true });
    }
  }, [isAuthenticated, navigate]);

  useEffect(() => {
    return () => { dispatch(clearError()); };
  }, [dispatch]);

  const handleChange = (field, value) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
    setErrors((prev) => ({ ...prev, [field]: '' }));
  };

  // 前端表单校验
  const validateForm = () => {
    const newErrors = {};

    if (!formData.username.trim()) {
      newErrors.username = '请输入用户名';
    } else if (formData.username.trim().length < 2) {
      newErrors.username = '用户名至少2个字符';
    } else if (formData.username.trim().length > 20) {
      newErrors.username = '用户名最多20个字符';
    }

    if (!formData.email.trim()) {
      newErrors.email = '请输入邮箱';
    } else if (!/^\S+@\S+\.\S+$/.test(formData.email)) {
      newErrors.email = '请输入有效的邮箱地址';
    }

    if (!formData.password) {
      newErrors.password = '请输入密码';
    } else if (formData.password.length < 6) {
      newErrors.password = '密码至少6个字符';
    }

    if (!formData.confirmPassword) {
      newErrors.confirmPassword = '请确认密码';
    } else if (formData.password !== formData.confirmPassword) {
      newErrors.confirmPassword = '两次输入的密码不一致';
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  // 提交注册
  const handleSubmit = (e) => {
    e.preventDefault();
    if (!validateForm()) return;

    dispatch(registerUser({
      username: formData.username.trim(),
      email: formData.email.trim(),
      password: formData.password,
    }));
  };

  return (
    <div className="register-page">
      <div className="register-card">
        {/* 头部 */}
        <div className="register-logo">
          <span className="logo-icon">🥗</span>
          <h1 className="logo-title">创建账号</h1>
          <p className="logo-subtitle">加入健康饮食助手，开启健康之旅</p>
        </div>

        <form className="register-form" onSubmit={handleSubmit} noValidate>
          {/* 用户名 */}
          <div className="form-group">
            <label className="form-label">用户名</label>
            <input
              type="text"
              className={`form-input ${errors.username ? 'form-input--error' : ''}`}
              placeholder="请输入用户名（2-20个字符）"
              value={formData.username}
              onChange={(e) => handleChange('username', e.target.value)}
              disabled={isLoading}
            />
            {errors.username && <span className="form-error">{errors.username}</span>}
          </div>

          {/* 邮箱 */}
          <div className="form-group">
            <label className="form-label">邮箱</label>
            <input
              type="email"
              className={`form-input ${errors.email ? 'form-input--error' : ''}`}
              placeholder="请输入邮箱地址"
              value={formData.email}
              onChange={(e) => handleChange('email', e.target.value)}
              disabled={isLoading}
            />
            {errors.email && <span className="form-error">{errors.email}</span>}
          </div>

          {/* 密码 */}
          <div className="form-group">
            <label className="form-label">密码</label>
            <input
              type="password"
              className={`form-input ${errors.password ? 'form-input--error' : ''}`}
              placeholder="请输入密码（至少6个字符）"
              value={formData.password}
              onChange={(e) => handleChange('password', e.target.value)}
              disabled={isLoading}
            />
            {errors.password && <span className="form-error">{errors.password}</span>}
          </div>

          {/* 确认密码 */}
          <div className="form-group">
            <label className="form-label">确认密码</label>
            <input
              type="password"
              className={`form-input ${errors.confirmPassword ? 'form-input--error' : ''}`}
              placeholder="请再次输入密码"
              value={formData.confirmPassword}
              onChange={(e) => handleChange('confirmPassword', e.target.value)}
              disabled={isLoading}
            />
            {errors.confirmPassword && <span className="form-error">{errors.confirmPassword}</span>}
          </div>

          {/* 服务端错误 */}
          {error && (
            <div className="form-server-error">
              <span>⚠️ {error}</span>
            </div>
          )}

          {/* 注册按钮 */}
          <button
            type="submit"
            className="form-submit-btn"
            disabled={isLoading}
          >
            {isLoading ? '注册中...' : '注 册'}
          </button>
        </form>

        {/* 底部跳转登录 */}
        <div className="register-footer">
          <span>已有账号？</span>
          <Link to="/login" className="register-link">立即登录</Link>
        </div>
      </div>
    </div>
  );
}

export default RegisterPage;
