# 关键词“深入讲解”页实现说明

## 触发链路

- Reader 悬浮卡片点击“深入讲解” → 跳转 `/term/:termId`。

## 页面渲染顺序（严格）

1. 进入页面后，先请求 `GET /api/terms/:termId/deep` 获取 **AI结构化解释** 并渲染。
2. AI解释渲染完成后，再异步请求 `GET /api/terms/:termId/search` 获取 **权威链接列表** 并插入。

## 后端接口

### 1) AI解释

- `GET /api/terms/:termId/deep?subject=&grade=&edition=`
- 24小时缓存：`term_deep_{termId}_{ctxKey}_{YYYYMMDD}`
- 800ms预算：超时/异常自动降级为数据库已有解释或缓存内容，并记录日志
- 双重校验：敏感词过滤 + 事实性风险规则（拒绝年份/百分比/统计口吻/外链等）

### 2) 权威搜索

- `GET /api/terms/:termId/search?subject=&grade=&edition=`
- 24小时缓存：`term_search_{termId}_{ctxKey}_{YYYYMMDD}`
- 来源筛选：优先 `.edu.cn/.gov.cn`、教育部/高校/期刊域名；屏蔽低质量站点
- 返回字段：`title/snippet(≤50字)/publishedAt/organization/url`
- 结果不足3条自动补齐预设链接；异常时降级预设并记录日志

## 前端展示

- AI解释区：展示150–250字解释，若降级会显示提示条（原因+是否缓存）。
- 链接区：异步插入3–5条链接卡片，含标题、摘要、日期、来源。

## 测试

- 后端：`api/lib/term-deep.test.ts`、`api/lib/edu-search.test.ts`
- 前端：`src/pages/TermDetail.test.tsx` 验证“先解释后链接”的调用顺序

