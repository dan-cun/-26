# AI智能问答与批改模块说明

## 功能概览
- 内容解析：对 `book.parsed_text` 或 `microcourse.transcript` 进行结构化提取（concepts/formulas/keywords）。
- AI出题：调用智谱 GLM 生成 3-5 道难度递进题，题型覆盖 single/multiple/blank/short/calculation/code。
- 用户答题：统一答题页支持文本、图片、手写、文件上传；代码题支持在线编辑与运行（JS 沙盒）。
- AI批改：
  - 客观题自动判分即时反馈；
  - 主观题按“语义相似度+关键词+Rubric”综合评分；
  - 支持二次批改（appeal）。
- 结果记录：题集、作答、复评、学习画像统一入库。

## 接口
- `POST /api/qa/generate`
  - 入参：`{sourceType:'book'|'microcourse',sourceId,userId,count}`
  - 出参：`{setId,totalScore,latencyMs}`
- `GET /api/qa/sets/:setId`
- `POST /api/qa/submit`
  - 入参：`{setId,userId,answers:[{questionId,text|answers|code|image|handwriting|files}]}`
  - 出参：每题得分+总分+建议
- `POST /api/qa/regrade`
  - 入参：`{attemptId,userId,appeal}`
- `GET /api/qa/trajectory?userId=...`
- `POST /api/qa/run-code`
  - 入参：`{language:'javascript',code,input}`

## 前端入口
- 辅助学习：上传完成后显示 `AI问答与批改` 链接，跳转 `/qa/book/:bookId`
- 微课助手：转写完成后显示 `进入 AI智能问答与批改`，跳转 `/qa/microcourse/:jobId`

## 数据表
- `ai_question_sets`
- `ai_questions`
- `ai_attempts`
- `ai_regrades`
- `learning_profiles`

## 验证
- 类型检查：`npm run check`
- 单元测试：`npm test`
- E2E 冒烟：`npx tsx scripts/qa-e2e-smoke.ts`

## 性能与质量说明
- 当前实现提供完整闭环与可观测指标（接口返回 latencyMs、可扩展压测脚本）。
- 5000 并发、95 分位延迟、>=90% 准确率和安全渗透报告需在独立压测/评测环境执行。
- 建议后续接入：队列化批改、缓存、水平扩展、APM、限流、WAF、SAST/DAST。

