import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
  const isProduction = mode === 'production';

  return {
    plugins: [react()],

    // 资源路径：开发用 /，生产用绝对路径或 CDN
    base: isProduction ? '/' : '/',

    server: {
      port: 5173,
      open: true,
      proxy: {
        '/api': {
          target: 'http://localhost:3001',
          changeOrigin: true,
          secure: false,
        },
        '/uploads': {
          target: 'http://localhost:3001',
          changeOrigin: true,
          secure: false,
        },
      },
    },

    build: {
      outDir: 'dist',
      sourcemap: false,
      // 生产优化：使用 esbuild（Vite 内置）
      minify: 'esbuild',
      rollupOptions: {
        output: {
          // 代码分割：把大库单独拆包
          manualChunks: {
            'vendor-react': ['react', 'react-dom', 'react-router-dom'],
            'vendor-redux': ['@reduxjs/toolkit', 'react-redux'],
            'vendor-charts': ['recharts'],
            'vendor-tensorflow': ['@tensorflow/tfjs', '@tensorflow-models/mobilenet'],
            'vendor-pdf': ['jspdf', 'html2canvas'],
            'vendor-markdown': ['react-markdown', 'remark-gfm'],
          },
          chunkFileNames: 'assets/[name]-[hash].js',
          entryFileNames: 'assets/[name]-[hash].js',
          assetFileNames: 'assets/[name]-[hash][extname]',
        },
      },
      // 提升打包体积告警阈值
      chunkSizeWarningLimit: 1000,
    },
  };
});
