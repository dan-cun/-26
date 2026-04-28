# Bugfix：LogicGraph 运行时报错（useRef 未定义）

## 现象（来自浏览器控制台）

- `The above error occurred in the <LogicGraph> component...`
- `ReferenceError: useRef is not defined`

栈信息指向：`src/pages/Microcourse.tsx` 中的 `LogicGraph`。

## 根因分析

- `LogicGraph` 内部使用了 `useRef(...)`（例如拖拽状态、容器引用）。
- 但文件顶部 React 的具名导入缺少 `useRef`，导致运行时 `useRef` 变量不存在，从而抛出 `ReferenceError`。

这类问题 TypeScript 不一定能提前发现（尤其在某些构建/转译配置下），但运行时会立即崩溃并中断该组件渲染。

## 修复方案

1) **补齐 Hook 导入**：在 `Microcourse.tsx` 中加入 `useRef`。

2) **增加错误边界**：用 `ErrorBoundary` 包裹 `LogicGraph`，即使未来逻辑图渲染出现其它异常，也不会导致整个页面白屏。

3) **错误上报与落盘**：
- 前端 `ErrorBoundary` 捕获异常后，向开发环境接口 `POST /api/_dev/frontend-error` 上报。
- 后端将其落盘到 `logs/error.log`，便于统一审计。

## 测试与验证

- 新增单测：
  - `LogicGraph` 可正常渲染（不再因 `useRef` 报错）
  - `ErrorBoundary` 可捕获子组件异常并渲染 fallback，同时触发上报

- 已通过：`npm.cmd run check`、`npm.cmd test -- --run`

