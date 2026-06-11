import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import path from 'path';
import { fileURLToPath } from 'url';
import config from './config/index.js';
import chatRoute from './routes/chatRoute.js';
import authRoute from './routes/authRoute.js';
import historyRoute from './routes/historyRoute.js';
import sessionRoute from './routes/sessionRoute.js';
import memoryRoute from './routes/memoryRoute.js';
import dietLogRoute from './routes/dietLogRoute.js';
import profileRoute from './routes/profileRoute.js';
import userPreferencesRoute from './routes/userPreferencesRoute.js';
import ragRoute from './routes/ragRoute.js';
import imageRecognitionRoute from './routes/imageRecognitionRoute.js';
import reportRoute from './routes/reportRoute.js';
import mealRoute from './routes/mealRoute.js';
import recipeRoute from './routes/recipeRoute.js';
import { startMemoryScheduler } from './services/memoryScheduler.js';
import { loadKnowledgeBase } from '../rag/ragLoader.js';
import supabase from './config/supabase.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();

app.set('trust proxy', 1);

// 安全头（生产环境稍严格，开发环境放宽 CSP）
const isProduction = config.nodeEnv === 'production';
app.use(helmet({
  contentSecurityPolicy: false,
  crossOriginEmbedderPolicy: false,
  crossOriginResourcePolicy: false,
  crossOriginOpenerPolicy: isProduction ? { policy: 'same-origin-allow-popups' } : false,
}));

// CORS：生产环境允许公网域名，开发环境放开
const allowedOrigins = isProduction
  ? [config.clientUrl, ...(config.clientUrl.replace('https://', 'http://') !== config.clientUrl ? [config.clientUrl.replace('https://', 'http://')] : [])]
  : config.clientUrl;
app.use(cors({
  origin: isProduction
    ? (origin, callback) => {
        // 允许无 origin 的请求（移动端 App、Postman 等）
        if (!origin) return callback(null, true);
        if (allowedOrigins.some(o => origin.startsWith(o) || origin === o)) {
          return callback(null, true);
        }
        callback(null, true); // 公网部署放宽 cors，由 nginx 层控制
      }
    : config.clientUrl,
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
}));

// 请求体大小限制
app.use(express.json({ limit: config.request.maxBodySize }));
app.use(express.urlencoded({ limit: config.request.maxBodySize, extended: true }));

// 请求超时中间件
app.use((req, res, next) => {
  res.setTimeout(config.request.requestTimeout, () => {
    if (!res.headersSent) {
      res.status(408).json({ success: false, message: '请求超时' });
    }
  });
  next();
});

app.use('/uploads', express.static(path.join(__dirname, '..', 'uploads'), { maxAge: '7d' }));

app.use('/api/health', async (req, res) => {
  let ragSummary = null;
  try {
    const { getKnowledgeSummary } = await import('../rag/ragLoader.js');
    ragSummary = getKnowledgeSummary ? getKnowledgeSummary() : null;
  } catch (e) { /* RAG未初始化 */ }
  res.json({ status: 'ok', timestamp: new Date().toISOString(), db: 'supabase', rag: ragSummary });
});
app.use('/api/auth', authRoute);
app.use('/api/chat', chatRoute);
app.use('/api/history', historyRoute);
app.use('/api/sessions', sessionRoute);
app.use('/api/memory', memoryRoute);
app.use('/api/diet-logs', dietLogRoute);
app.use('/api/profile', profileRoute);
app.use('/api/user-preferences', userPreferencesRoute);
app.use('/api', ragRoute);
app.use('/api/image-recognition', imageRecognitionRoute);
app.use('/api/report', reportRoute);
app.use('/api/meal', mealRoute);
app.use('/api/recipe', recipeRoute);

app.use((err, req, res, _next) => {
  const status = err.status || 500;
  console.error(`❌ 服务错误:`, {
    message: err.message,
    path: req.path,
    method: req.method,
  });

  res.status(status).json({
    success: false,
    message: err.message || '服务器内部错误',
  });
});

async function startServer() {
  console.log('📚 正在初始化 RAG 知识库...');
  loadKnowledgeBase();
  console.log('📚 RAG 知识库已加载');

  const host = process.env.HOST || '0.0.0.0';
  app.listen(config.port, host, () => {
    console.log(`🍎 健康饮食助手运行中: http://${host === '0.0.0.0' ? 'localhost' : host}:${config.port}`);
    console.log(`🗄️ Supabase: ${config.supabase.url}`);
    console.log(`🌐 环境: ${config.nodeEnv}`);
    console.log(`📡 监听: ${host}:${config.port}`);

    startMemoryScheduler();
  });
}

startServer();

async function verifySupabaseConnection() {
  try {
    const { error } = await supabase.from('profiles').select('count', { count: 'exact', head: true });
    if (error) {
      console.warn('⚠️ Supabase 连接验证失败:', error.message);
      console.warn('💡 请先在 Supabase SQL Editor 中执行 supabase_schema.sql');
    } else {
      console.log('✅ Supabase 连接成功');
    }
  } catch (e) {
    console.warn('⚠️ Supabase 连接验证异常:', e.message);
  }
}

setTimeout(verifySupabaseConnection, 2000);

export default app;
