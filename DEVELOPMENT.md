# 开发指南 (DEVELOPMENT.md)

## 环境要求

- Node.js >= 18.20
- npm >= 9.0

## 常用命令

| 命令 | 说明 |
| :--- | :--- |
| `npm install` | 安装依赖（`pdf-lib`、Vite、TypeScript、Vitest、Playwright） |
| `npm run dev` | 启动本地开发服务器 |
| `npm run typecheck` | 执行 TypeScript 严格类型检查 |
| `npm run build` | 类型检查并构建生产静态资源至 `dist/` |
| `npm test` | 运行 Vitest 单元测试与集成测试 |
| `npm run test:e2e` | 运行 Playwright 桌面端与移动端端到端测试 |
| `npm run test:smoke` | 运行零依赖 Node.js 核心逻辑冒烟测试 |

## 扩展新的数据源适配器

1. 在 `src/adapters/` 中新建适配器类并实现 `DataSourceAdapter` 接口（`fetchAlbumMeta` 与 `fetchImageBytes`）。
2. 在 `src/adapters/index.ts` 中根据配置注入新适配器。
3. 请勿在前端适配器代码中写入任何私有密钥、账号密码或硬编码 Token。
