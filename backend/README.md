# jm-web 轻量授权后端 (`backend/`)

对应架构 B 的无状态轻量 API 服务，只负责获取漫画元数据与流式代理带 CORS 头的图片，**不在服务端执行图片拼接、不生成或保存任何 PDF 文件**。

## 1. 本地 / 服务器直接运行

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt

cp .env.example .env
# 编辑 .env，将 ALLOWED_ORIGINS 设为你的前端域名（如 https://你的用户名.github.io）

uvicorn app.main:app --host 127.0.0.1 --port 8000
```

## 2. Docker 运行

```bash
cd backend
cp .env.example .env
# 编辑 .env 配置 ALLOWED_ORIGINS 与 PUBLIC_BASE_URL
docker compose up -d --build
```

## 3. 配置 HTTPS 反向代理（Nginx 示例）

由于 GitHub Pages 使用 HTTPS，后端 API 也必须通过 HTTPS 对外提供服务，否则浏览器会拦截混合内容（Mixed Content）：

```nginx
server {
    listen 443 ssl http2;
    server_name api.yourdomain.com;

    # 你的 SSL 证书配置...

    location / {
        proxy_pass http://127.0.0.1:8000;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

若使用反向代理，请在 `.env` 中设置：

```env
TRUST_PROXY=true
PUBLIC_BASE_URL=https://api.yourdomain.com
ALLOWED_ORIGINS=https://你的用户名.github.io
```

## 4. 连接前端

在前端仓库构建时配置环境变量（GitHub Actions 中可设为 Repository Variable `VITE_API_BASE_URL`）：

```bash
VITE_API_BASE_URL=https://api.yourdomain.com npm run build
```
