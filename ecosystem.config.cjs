/**
 * PM2 进程管理配置
 *
 * 使用方式：
 *   pm2 start ecosystem.config.cjs      # 启动
 *   pm2 stop health-diet-server         # 停止
 *   pm2 restart health-diet-server      # 重启
 *   pm2 reload health-diet-server       # 平滑重启
 *   pm2 delete health-diet-server       # 删除
 *   pm2 save                            # 保存当前进程列表
 *   pm2 startup                         # 设置开机自启
 */

module.exports = {
  apps: [
    {
      name: 'health-diet-server',
      script: 'src/index.js',
      cwd: './server',
      // 生产环境
      env: {
        NODE_ENV: 'production',
        PORT: 3001,
        HOST: '0.0.0.0',
      },
      // 开发环境（pm2 start ecosystem.config.cjs --env development）
      env_development: {
        NODE_ENV: 'development',
        PORT: 3001,
        HOST: '0.0.0.0',
      },
      // 进程数：单实例
      instances: 1,
      exec_mode: 'fork',
      // 内存超限自动重启
      max_memory_restart: '512M',
      // 崩溃自动重启
      autorestart: true,
      // 文件变更监听（仅开发）
      watch: false,
      // 日志配置
      error_file: './logs/pm2-error.log',
      out_file: './logs/pm2-out.log',
      log_date_format: 'YYYY-MM-DD HH:mm:ss',
      merge_logs: true,
      // 启动延时
      listen_timeout: 10000,
      kill_timeout: 5000,
    },
  ],
};
