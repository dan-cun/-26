# 日志审计与修复记录

## 现状

- 项目默认只输出控制台日志，仓库内不存在持久化的日志文件（未发现 `*.log` 或 `logs/` 目录）。
- 既有一些 `console.error(...)` 仅在特定条件触发（例如数据库未应用 RPC 函数时的 `persist failed`）。

## 本次新增

### 1) 持久化日志文件

- 新增 `api/lib/logger.ts`：将日志按 JSONL 形式写入 `logs/server.log`，错误级别同时写入 `logs/error.log`。
- 新增 `api/middleware/request-logger.ts`：记录每个 HTTP 请求的 `method/path/status/ms/ua/ip`。
- 在 `api/app.ts` 中注册：
  - `requestLogger`
  - `unhandledRejection/uncaughtException` 兜底写日志

### 2) 消除已知“可预期报错”

- `apply_resource_upload_event` RPC 在未应用迁移时会导致 `persistResourceUploaded` 报错。
- 现将 `persistResourceUploaded` 改为：
  - 先尝试 RPC
  - 若识别为“函数缺失”，自动降级为原先的直写表逻辑（`courses/course_runtime_stats/operation_logs`），并写入日志
  - 不再向上抛异常，避免污染控制台与影响业务流程

## 验证

- `npm.cmd run check` 通过
- `npm.cmd test -- --run` 通过

