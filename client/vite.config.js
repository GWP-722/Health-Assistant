import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Vite 构建工具配置文件
// 参考：https://vitejs.dev/config/
export default defineConfig({
  // 使用 React 插件，支持 JSX 编译和 HMR 热更新
  plugins: [react()],

  // 开发服务器配置
  server: {
    port: 5173,          // 前端开发服务器端口
    open: true,          // 启动后自动打开浏览器
    // 配置代理：将 /api 开头的请求转发到后端 Express 服务
    proxy: {
      '/api': {
        target: 'http://localhost:3001',  // 后端服务地址
        changeOrigin: true,               // 修改请求头中的 Origin
        secure: false                     // 不验证 SSL 证书
      },
      '/uploads': {
        target: 'http://localhost:3001',  // 图片静态资源代理
        changeOrigin: true,
        secure: false
      }
    }
  },

  // 生产构建配置
  build: {
    outDir: 'dist',      // 构建输出目录
    sourcemap: false     // 生产环境不生成 sourcemap
  }
});
