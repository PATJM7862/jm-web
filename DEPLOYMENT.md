# 部署指南 (DEPLOYMENT.md)

## 1. GitHub Pages 自动部署（纯静态前端）

仓库已内置 `.github/workflows/deploy.yml`：

1. 将项目推送至 GitHub 仓库的 `main` 分支。
2. 在 GitHub 仓库 `Settings -> Pages` 中，将 `Source` 设置为 **GitHub Actions**。
3. 每次推送到 `main` 分支（或手动触发 `workflow_dispatch`），工作流将自动执行：
   - `npm ci`
   - `npm run typecheck && npm test`
   - `npm run build`（自动注入 `BASE_PATH="/<repo-name>/"`）
   - 上传 `dist/` 并发布至 GitHub Pages。

## 2. 架构 B 轻量授权 API（可选）

若需对接真实漫画数据源，需额外部署一个轻量授权后端服务（如独立 FastAPI / Cloudflare Worker / Node 服务），并将前端环境变量 `VITE_API_BASE_URL` 配置为该服务地址。

> **注意**：涉及新增外部服务、云资源或实际线上部署操作前，请先确认合规授权范围及资源配置方案。
