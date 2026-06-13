import { Routes, Route, Navigate } from 'react-router-dom';
import { useSelector } from 'react-redux';

import MainLayout from './components/layout/MainLayout.jsx';
import ToastContainer from './components/common/Toast.jsx';

import HomePage from './pages/HomePage.jsx';
import LoginPage from './pages/LoginPage.jsx';
import RegisterPage from './pages/RegisterPage.jsx';
import DietLogPage from './pages/DietLogPage.jsx';
import ProfilePage from './pages/ProfilePage.jsx';
import NutritionReportPage from './pages/NutritionReportPage.jsx';
import MealParsePage from './pages/MealParsePage.jsx';
import RecipeGeneratorPage from './pages/RecipeGeneratorPage.jsx';

import './App.css';

/**
 * 路由守卫组件：未登录用户重定向到登录页
 */
function ProtectedRoute({ children }) {
  const { isAuthenticated } = useSelector((state) => state.auth);

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  return children;
}

/**
 * 根组件 App（第3周重构版）
 * 路由结构：
 *  /login     → 登录页
 *  /register  → 注册页
 *  /          → ProtectedRoute 包裹的主布局（需登录）
 */
function App() {
  return (
    <div className="app-container">
      <Routes>
        {/* 公开路由：不需要登录 */}
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />

        {/* 受保护路由：必须登录才能访问 */}
        <Route
          path="/"
          element={
            <ProtectedRoute>
              <MainLayout />
            </ProtectedRoute>
          }
        >
          <Route index element={<HomePage />} />
          <Route path="diet-log" element={<DietLogPage />} />
          <Route path="profile" element={<ProfilePage />} />
          <Route path="report" element={<NutritionReportPage />} />
          <Route path="meal-parse" element={<MealParsePage />} />
          <Route path="recipe-generator" element={<RecipeGeneratorPage />} />
        </Route>

        {/* 未匹配路由重定向到首页 */}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      <ToastContainer />
    </div>
  );
}

export default App;
