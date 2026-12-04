# 技术可行性调研报告 (FEASIBILITY.md)

## 1. 调研范围与参考依据

- **已查阅参考项目**：`hect0x7/JMComic-Crawler-Python`（GitHub 公开仓库及文档，含同步/异步客户端、域名切换、图片反打乱 `JmImageTool.get_num` / `decode_and_save`、移动端 API 加解密 `JmCryptoTool` 与内置插件体系）。
- **未在当前沙箱中提供的参考文件**：`pat_cloud` 中的 JM 插件、`jm_core.py`、`plugin.py`、`config.yml` 未出现在当前工作区中，因此本报告仅基于上述公开参考项目及浏览器安全规范进行分析，不臆测未见文件内部实现。
- **沙箱网络说明**：当前执行环境禁用出站网络，未对第三方站点执行在线实测；所有浏览器限制均基于标准 Web 安全模型与参考项目协议特征分析，**禁止将未经实测验证的第三方接口描述为"已可直接浏览器访问"**。

## 2. 参考项目核心机制分析

| 能力模块 | JMComic-Crawler-Python 实现机制 | 浏览器直接复现评估 |
| :--- | :--- | :--- |
| **元数据与章节获取** | 支持 HTML 网页解析与移动端 API（需特定请求头 `token` / `tokenparam`、UA 伪装，响应 `data` 字段使用 `AES-256-ECB` 加密，密钥基于时间戳与 `APP_DATA_SECRET` 派生） | **不可直接纯前端实现**：涉及自定义受限请求头、反爬/Cloudflare 校验，且在公开前端暴露 `APP_*_SECRET` 违反"不在公开前端代码中存放任何密钥"原则 |
| **图片下载** | 多域名轮询与失败率切换，按章节并发抓取图片二进制流 | **受 CORS 限制**：第三方图床未向 GitHub Pages 源返回 `Access-Control-Allow-Origin`，浏览器 `fetch` 及 Canvas 像素读取（Tainted Canvas）会被同源策略拦截 |
| **图片反打乱 (Descramble)** | 基于 `aid`、`scramble_id`（默认 `220980`）与 `md5(aid + filename)` 计算分段数 `num`，将图片按垂直切片逆序拼接还原 | **可纯前端实现**：使用纯 TS MD5 + `OffscreenCanvas` / `HTMLCanvasElement` 即可在浏览器或 Worker 中完成 |
| **并发控制、重试与取消** | 多层线程池/协程调度、`DownloadControl` 协作式取消 | **可纯前端实现**：通过 `AbortController` + 有界并发队列即可在浏览器中实现 |
| **PDF 生成** | Python 端合并图片为 PDF | **可纯前端实现**：通过 `pdf-lib` 在 Web Worker 中直接合成有序 PDF 并触发浏览器下载 |

## 3. 障碍与结论

1. **纯前端直连第三方源（架构 A）不可行原因**：
   - **CORS 跨源限制**：第三方 API 与图床域名默认不允许第三方网页跨域 `fetch` 与 Canvas 像素读取，无法完成图片反打乱。
   - **受限请求头与风控**：浏览器禁止脚本设置 `User-Agent`、`Cookie`、`Referer` 等受控请求头，也无法在无代理情况下稳定通过第三方站点反爬校验。
   - **密钥安全原则**：移动端接口签名密钥与解密密钥不得硬编码于 GitHub Pages 公开前端代码中。
2. **可行方案与架构选择**：
   - **前端计算（已完成）**：ID 校验、有序任务队列、并发/超时/重试/取消、图片反打乱、Web Worker `pdf-lib` PDF 合成、IndexedDB 缓存及响应式 UI 全部在纯浏览器端完成，支持通过 GitHub Pages 免费托管。
   - **数据接入（推荐架构 B）**：通过解耦的 `DataSourceAdapter` 接口，在生产环境对接**用户确认部署的轻量授权 API 服务**（由后端负责合规鉴权、接口签名/解密、返回带合法 CORS 头的元数据与授权图片代理流），前端保持零密钥、零服务器 PDF 合成负担。
   - **离线开发与测试**：内置 `MockDataSourceAdapter`，使用本地确定性生成的合法测试 PNG 验证完整下载、取消、缓存与 PDF 合成链路。
