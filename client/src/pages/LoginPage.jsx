import { useState, useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Link, useNavigate } from 'react-router-dom';
import { loginUser, clearError } from '../store/authSlice.js';
import './LoginPage.css';

/**
 * 登录页组件
 *
 * 支持用户名或邮箱登录
 * 登录成功后自动跳转到主对话界面
 */
function LoginPage() {
  const dispatch = useDispatch();
  const navigate = useNavigate();

  const { isAuthenticated, isLoading, error } = useSelector((state) => state.auth);

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState({});

  // 登录成功后自动跳转
  useEffect(() => {
    if (isAuthenticated) {
      navigate('/', { replace: true });
    }
  }, [isAuthenticated, navigate]);

  // 组件卸载时清除错误
  useEffect(() => {
    return () => { dispatch(clearError()); };
  }, [dispatch]);

  // 表单前端校验
  const validateForm = () => {
    const newErrors = {};
    if (!username.trim()) {
      newErrors.username = '请输入用户名或邮箱';
    }
    if (!password) {
      newErrors.password = '请输入密码';
    } else if (password.length < 6) {
      newErrors.password = '密码至少6个字符';
    }
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  // 提交登录表单
  const handleSubmit = (e) => {
    e.preventDefault();
    if (!validateForm()) return;
    dispatch(loginUser({ username: username.trim(), password }));
  };

  return (
    <div className="login-page">
      <div className="login-card">
        {/* 头部Logo */}
        <div className="login-logo">
          <span className="logo-icon">🥗</span>
          <h1 className="logo-title">健康饮食助手</h1>
          <p className="logo-subtitle">AI 驱动的智能营养师</p>
        </div>

        {/* 表单 */}
        <form className="login-form" onSubmit={handleSubmit} noValidate>
          {/* 用户名/邮箱输入 */}
          <div className="form-group">
            <label className="form-label">用户名 / 邮箱</label>
            <input
              type="text"
              className={`form-input ${errors.username ? 'form-input--error' : ''}`}
              placeholder="请输入用户名或邮箱"
              value={username}
              onChange={(e) => { setUsername(e.target.value); setErrors(prev => ({ ...prev, username: '' })); }}
              disabled={isLoading}
              autoComplete="username"
            />
            {errors.username && <span className="form-error">{errors.username}</span>}
          </div>

          {/* 密码输入 */}
          <div className="form-group">
            <label className="form-label">密码</label>
            <input
              type="password"
              className={`form-input ${errors.password ? 'form-input--error' : ''}`}
              placeholder="请输入密码"
              value={password}
              onChange={(e) => { setPassword(e.target.value); setErrors(prev => ({ ...prev, password: '' })); }}
              disabled={isLoading}
              autoComplete="current-password"
            />
            {errors.password && <span className="form-error">{errors.password}</span>}
          </div>

          {/* 服务端错误提示 */}
          {error && (
            <div className="form-server-error">
              <span>⚠️ {error}</span>
            </div>
          )}

          {/* 登录按钮 */}
          <button
            type="submit"
            className="form-submit-btn"
            disabled={isLoading}
          >
            {isLoading ? '登录中...' : '登 录'}
          </button>
        </form>

        {/* 底部跳转注册 */}
        <div className="login-footer">
          <span>还没有账号？</span>
          <Link to="/register" className="login-link">立即注册</Link>
        </div>
      </div>
    </div>
  );
}

export default LoginPage;
