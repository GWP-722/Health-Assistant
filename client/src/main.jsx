import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { Provider } from 'react-redux';

// 导入 Redux Store 实例
import store from './store/index.js';

// 导入根组件
import App from './App.jsx';

// 导入全局样式
import './index.css';
import 'highlight.js/styles/github-dark.css';

// 获取根 DOM 节点并渲染 React 应用
// 外层包裹 BrowserRouter（路由）和 Provider（Redux 状态管理）
ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <Provider store={store}>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </Provider>
  </React.StrictMode>
);
