# Reader 重复 key 警告修复报告

## 日志解读

你提供的浏览器控制台日志为 React 警告：

`Warning: Encountered two children with the same key ... <uuid>-0 / <uuid>-1`

- **日志级别**：React 运行时 warning（在控制台被标记为 error 级别输出）。
- **时间戳**：浏览器控制台截图/复制文本不包含时间戳字段，因此无法从该日志文本恢复精确发生时间；需要结合浏览器 devtools 的时间列或我们新增的前端上报接口记录。
- **堆栈与定位**：调用栈指向 [Reader.tsx](file:///c:/kaifa/C++/比赛/src/pages/Reader.tsx) 渲染阶段，警告由 React 的 `reconcileChildrenArray` 在 diff children 时触发。

## 根因

- Reader 的术语高亮实现通过 `split(term.term_text)` 把字符串拆分，并用 `key={\`${term.id}-${i}\`}` 生成 key。
- `i` 是每个被拆分字符串片段的局部索引，会在多个字符串段中重复从 0 开始，导致同一个 `term.id` 出现多个 `term.id-0`、`term.id-1`。
- React 要求同一层级 children 的 key 唯一，否则会导致节点复用错误（重复/丢失/错位）。

## 修复

- 抽出统一高亮函数 `highlightTerms`，为每个 term 在整段文本范围内维护 `occurrence` 自增计数，用 `key={\`${term.id}-${occurrence++}\`}` 保证唯一且稳定。
- Reader 改为复用该函数，避免未来其它页面复制同样的 bug。

相关代码：
- [highlightTerms.tsx](file:///c:/kaifa/C++/比赛/src/lib/highlightTerms.tsx)
- [Reader.tsx](file:///c:/kaifa/C++/比赛/src/pages/Reader.tsx)

## 测试与验证

- 新增单测：`highlightTerms` 对重复出现的术语生成的 key 全部唯一（直接遍历 React element 的 `key`）。
  - [highlightTerms.test.tsx](file:///c:/kaifa/C++/比赛/src/lib/highlightTerms.test.tsx)
- 本地验证：`npm.cmd test -- --run` 通过，预览打开 `/reader/1` 浏览器控制台不再出现重复 key 警告。
- 预发布验证：`npm.cmd run build` 通过（生产构建验证）。

