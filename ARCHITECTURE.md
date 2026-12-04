# 系统架构设计 (ARCHITECTURE.md)

## 1. 架构选型

根据调研结论，项目采用 **架构 B（GitHub Pages 静态前端 + 可插拔轻量授权 API）** 为目标生产架构，同时保持核心下载与 PDF 合成引擎完全运行于浏览器端：

- **前端托管**：GitHub Pages（纯静态 HTML/JS/CSS + Web Worker，零服务器计算与存储成本）。
- **核心计算**：图片反打乱（Canvas/OffscreenCanvas）、并发调度、IndexedDB 缓存、PDF 合成（`pdf-lib` in Web Worker）全部在用户浏览器本地完成，生成的 PDF 不经过或滞留任何服务端。
- **数据源解耦**：所有外部请求通过 `DataSourceAdapter` 抽象接口隔离，UI 与核心下载器不感知具体数据源实现。

## 2. 模块划分

```text
src/
├── core/                  # 与 UI 完全解耦的核心业务逻辑
│   ├── types.ts           # 领域模型与适配器接口定义
│   ├── validation.ts      # 漫画 ID 规范化校验与安全文件名处理
│   ├── scramble.ts        # 纯 TS MD5 与图片分片数计算 (getSegmentationNum)
│   ├── taskQueue.ts       # 有界并发队列、单次超时、指数退避重试、AbortSignal 取消
│   ├── imageProcessor.ts  # Canvas / OffscreenCanvas 图片反打乱与格式统一
│   ├── pdfBuilder.ts      # pdf-lib 有序 PDF 合成
│   ├── workers/
│   │   └── pdf.worker.ts  # 后台线程 PDF 合成，避免阻塞主线程 UI
│   ├── cache.ts           # IndexedDB 图片缓存与本地下载历史
│   └── downloader.ts      # JmDownloader 主控器（进度、速率、ETA、内存释放）
├── adapters/              # 可替换数据源实现
│   ├── mockAdapter.ts     # 本地授权测试适配器（纯 TS 生成合法 PNG）
│   ├── httpApiAdapter.ts  # 架构 B 轻量授权 API 适配器
│   └── index.ts           # 适配器工厂
└── ui/                    # 极简响应式交互层
    └── app.ts             # DOM 事件绑定、进度展示、错误提示
```

## 3. 架构 B 后端接口契约（需用户确认后方可部署）

前端通过环境变量 `VITE_API_BASE_URL` 指向轻量授权 API：

1. `GET /api/v1/albums/:comicId`
   - 返回 JSON 结构需符合 `AlbumMeta`（`id`, `title`, `authors`, `tags`, `totalPages`, `chapters[]`）。
   - 响应头需包含合法的 `Access-Control-Allow-Origin`（仅允许授权前端域名）。
2. `GET <chapter.imageUrls[i]>`
   - 返回图片二进制流，且允许跨域读取（`Access-Control-Allow-Origin`），以便浏览器执行 Canvas 反打乱。

## 4. 安全与性能设计

- **零前端密钥**：前端代码中不包含任何账号、密码、Cookie 或 API 签名密钥。
- **内存释放**：PDF 合成完成后立即清空中间图片数组引用，显式关闭 `ImageBitmap`，并及时 `URL.revokeObjectURL`。
- **后端防护要求（若启用架构 B）**：应对公开接口实施 IP 限流、请求超时控制（如 15s）、单任务页数/总大小配额限制、禁止透传内部堆栈信息。
