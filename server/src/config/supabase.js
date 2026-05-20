import { createClient } from '@supabase/supabase-js';
import config from './index.js';

/**
 * 后端 Supabase 客户端（使用 Service Role Key）
 *
 * 拥有最高权限，绕过 RLS
 * 仅用于服务端 API，严禁暴露到前端
 */
const supabase = createClient(
  config.supabase.url,
  config.supabase.serviceRoleKey,
  {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  }
);

export default supabase;
