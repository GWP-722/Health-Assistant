import { createClient } from '@supabase/supabase-js';

/**
 * 前端 Supabase 客户端（使用 Anon Key）
 *
 * 权限由 RLS 控制，仅能执行策略允许的操作
 * 绝不在此处使用 service_role key
 */
const supabaseUrl = 'https://dheotibznojwztvfcjiq.supabase.co';
const supabaseAnonKey = 'sb_publishable_2OxR7VKi9yDNpt7RjKm8DA_Ku1UB8ID';

const supabase = createClient(supabaseUrl, supabaseAnonKey);

export default supabase;
