#!/bin/bash
# ============================================================
# 健康饮食助手 — 一键部署脚本
# ============================================================
# 使用方法：
#   chmod +x deploy.sh
#   ./deploy.sh
#
# 前提条件：
#   1. 服务器已安装 Node.js 18+、npm、PM2、Nginx
#   2. 将项目代码上传到服务器的 /opt/health-diet-assistant 目录
#   3. 修改下方 DOMAIN 变量为实际域名
#   4. SSL 证书已通过 certbot 获取
# ============================================================

set -e

# ─── 配置 ──────────────────────────────────────────
DOMAIN="yourdomain.com"
PROJECT_DIR="/opt/health-diet-assistant"
FRONTEND_DIST="/usr/share/nginx/health-diet/dist"
NGINX_CONF="/etc/nginx/sites-available/health-diet"

echo "========================================"
echo "  健康饮食助手 - 生产环境部署"
echo "========================================"
echo ""
echo "域名: $DOMAIN"
echo "项目目录: $PROJECT_DIR"
echo ""

# ─── 1. 构建前端 ────────────────────────────────────
echo "[1/5] 安装前端依赖并构建..."
cd "$PROJECT_DIR/client"

# 修改生产环境变量
cat > .env.production << ENVEOF
VITE_API_BASE_URL=https://$DOMAIN/api
VITE_APP_NAME=健康饮食助手
VITE_APP_VERSION=1.0.0
ENVEOF

npm install --production=false
npm run build
echo "✅ 前端构建完成"

# ─── 2. 部署前端静态文件 ────────────────────────────
echo "[2/5] 部署前端静态文件..."
sudo mkdir -p "$FRONTEND_DIST"
sudo rm -rf "$FRONTEND_DIST"/*
sudo cp -r dist/* "$FRONTEND_DIST/"
sudo chown -R www-data:www-data "$FRONTEND_DIST"
echo "✅ 前端部署完成 → $FRONTEND_DIST"

# ─── 3. 安装后端依赖 ─────────────────────────────────
echo "[3/5] 安装后端依赖..."
cd "$PROJECT_DIR/server"

# 复制生产环境变量
if [ ! -f .env ]; then
  cp .env.production .env
  # 替换域名
  sed -i "s/CLIENT_URL=.*/CLIENT_URL=https:\/\/$DOMAIN/g" .env
fi

npm install --production
echo "✅ 后端依赖安装完成"

# ─── 4. 配置 Nginx ───────────────────────────────────
echo "[4/5] 配置 Nginx..."
sudo cp "$PROJECT_DIR/nginx.conf" "$NGINX_CONF"

# 替换域名
sudo sed -i "s/yourdomain.com/$DOMAIN/g" "$NGINX_CONF"

# 启用站点
if [ ! -L "/etc/nginx/sites-enabled/health-diet" ]; then
  sudo ln -s "$NGINX_CONF" /etc/nginx/sites-enabled/health-diet
fi

# 测试配置
sudo nginx -t
echo "✅ Nginx 配置完成"

# ─── 5. 启动后端服务 ─────────────────────────────────
echo "[5/5] 启动后端服务..."
cd "$PROJECT_DIR"

# 创建日志目录
mkdir -p logs

# 安装 PM2（如果未安装）
if ! command -v pm2 &> /dev/null; then
  echo "安装 PM2..."
  npm install -g pm2
fi

# 启动/重启服务
pm2 delete health-diet-server 2>/dev/null || true
pm2 start ecosystem.config.cjs --env production
pm2 save

# 重载 Nginx
sudo nginx -s reload

echo ""
echo "========================================"
echo "  ✅ 部署完成！"
echo "========================================"
echo ""
echo "访问地址: https://$DOMAIN"
echo "后端健康检查: https://$DOMAIN/api/health"
echo ""
echo "常用命令:"
echo "  pm2 status                查看服务状态"
echo "  pm2 logs health-diet-server  查看日志"
echo "  pm2 restart health-diet-server  重启服务"
echo "  sudo nginx -s reload         重载 Nginx"
echo ""
