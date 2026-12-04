# JM Web Downloader (`jm-web`)

基于 Vite + TypeScript + `pdf-lib` 构建的纯浏览器端漫画 PDF 合成下载工具。核心下载调度、图片反打乱、IndexedDB 缓存与 PDF 生成全部在浏览器本地完成，支持通过 GitHub Pages 静态部署。

> **合规声明**：本项目仅用于获准访问的内容与授权测试数据，不绕过任何访问控制、认证要求或内容授权限制，不在公开前端代码中存放任何密钥，也不将用户生成的 PDF 提交至公开仓库。

## 核心特性

- **极简交互**：输入漫画 ID（支持纯数字或 `JM` 前缀）即可校验、下载并触发浏览器本地 PDF 下载。
- **解耦架构**：`core/` 核心引擎与 `adapters/` 数据源、`ui/` 界面完全分离，支持无缝切换数据源。
- **稳定可靠**：内置有界并发队列、单页超时控制、指数退避重试与随时取消（`AbortController`）。
- **本地加速**：Web Worker 后台合成 PDF，IndexedDB 本地缓存已处理页面与历史记录，支持一键清理。
- **响应式与深色模式**：自动适配桌面端、移动端及系统深色主题。

## 快速开始

```bash
npm install
npm run dev
```

构建生产静态包：

```bash
npm run build
```

默认情况下（未设置 `VITE_API_BASE_URL`），应用使用 `MockDataSourceAdapter` 提供授权测试数据以验证完整流程。如需对接架构 B 的轻量授权 API，请设置环境变量：

```bash
VITE_API_BASE_URL=https://your-authorized-api.example.com npm run build
```

## 相关文档

- [技术可行性调研 (FEASIBILITY.md)](./FEASIBILITY.md)
- [系统架构设计 (ARCHITECTURE.md)](./ARCHITECTURE.md)
- [开发指南 (DEVELOPMENT.md)](./DEVELOPMENT.md)
- [部署指南 (DEPLOYMENT.md)](./DEPLOYMENT.md)
- [测试报告 (TEST_REPORT.md)](./TEST_REPORT.md)
