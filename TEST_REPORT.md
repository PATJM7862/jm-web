# 测试报告 (TEST_REPORT.md)

## 1. 当前离线沙箱实测结果

在当前无外网访问权限的沙箱环境中，已直接运行零依赖 Node.js 冒烟测试验证核心算法逻辑：

- **执行命令**：`node --test tests/node-smoke.mjs`
- **测试环境**：Node.js v18.20.4
- **测试结果**：2 / 2 通过
  - `ID validation normalizes JM prefix and leading zeros`：通过
  - `Task queue preserves order under bounded concurrency`：通过

## 2. 完整自动化测试套件（待联网安装依赖后执行）

受限于当前沙箱无法执行 `npm install` 下载 `vite`、`typescript`、`pdf-lib`、`vitest` 与 `@playwright/test`，以下已编写完成的测试套件需在联网环境安装依赖后运行：

| 测试层级 | 文件路径 | 覆盖场景 | 执行命令 |
| :--- | :--- | :--- | :--- |
| **单元测试** | `tests/unit/validation.test.ts` | 正常 ID、JM 前缀、前导零、空值、非法字符、超长 ID、文件名清理 | `npm test` |
| **单元测试** | `tests/unit/scramble.test.ts` | RFC 1321 MD5 向量校验、分段数 `getSegmentationNum` 边界值 | `npm test` |
| **单元测试** | `tests/unit/taskQueue.test.ts` | 有界并发与结果保序、失败重试、单次超时、AbortSignal 取消 | `npm test` |
| **集成测试** | `tests/integration/pipeline.test.ts` | `MockDataSourceAdapter` + `JmDownloader` + `pdf-lib` 生成多页 PDF、页数与 `%PDF-` 头校验、404 异常 | `npm test` |
| **E2E 测试** | `tests/e2e/app.spec.ts` | Desktop Chrome & Mobile Pixel 7：非法 ID 提示、授权测试数据 PDF 下载、下载取消、404 错误提示 | `npm run test:e2e` |

## 3. 模拟测试与真实数据源区分声明

- 上述所有集成测试与 E2E 测试均使用 `MockDataSourceAdapter`（基于本地纯 TS 生成的确定性合法 PNG 图像）完成验证，**不代表真实第三方漫画数据源已通过在线联调**。
- 真实数据源联调需在用户确认部署架构 B 轻量授权 API 并配置 `VITE_API_BASE_URL` 后进行。
