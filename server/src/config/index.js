import dotenv from 'dotenv';
dotenv.config();

const config = {
  port: process.env.PORT || 3001,

  nodeEnv: process.env.NODE_ENV || 'development',

  supabase: {
    url: process.env.SUPABASE_URL || '',
    serviceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY || '',
    anonKey: process.env.SUPABASE_ANON_KEY || '',
  },

  deepseek: {
    apiKey: process.env.DEEPSEEK_API_KEY,
    apiUrl: process.env.DEEPSEEK_API_URL || 'https://api.deepseek.com/chat/completions',
    model: process.env.DEEPSEEK_MODEL || 'deepseek-v4-flash',
    reasoningModel: process.env.DEEPSEEK_REASONING_MODEL || 'deepseek-v4-flash',
  },

  baidu: {
    apiKey: process.env.BAIDU_API_KEY || '',
    secretKey: process.env.BAIDU_SECRET_KEY || '',
  },

  clientUrl: process.env.CLIENT_URL || 'http://localhost:5173',

  jwt: {
    secret: process.env.JWT_SECRET || 'health_diet_jwt_secret_key_2026',
    expiresIn: '7d',
  },

  // 生产环境请求限制
  request: {
    maxBodySize: process.env.MAX_BODY_SIZE || '50mb',
    requestTimeout: parseInt(process.env.REQUEST_TIMEOUT) || 120000,
  },
};

export default config;
