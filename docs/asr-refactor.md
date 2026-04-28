# 语音转写模块重构说明

## 目标

- 不再返回“演示文本/虚假内容”。当转写失败时返回空结果并附带明确错误码与原因。
- 引入重试、负载均衡、熔断与多引擎热备，提高可用性。
- 对音频进行校验、可选降噪预处理与分片优化。

## 新流程（后端）

入口：`api/lib/asr/transcribeWav(wavPath)`

- 音频校验：文件存在、大小、ffprobe duration 等，异常直接返回 `AUDIO_INVALID/AUDIO_SILENT`。
- 可选预处理：`ASR_DENOISE=1` 时执行 `afftdn + loudnorm`。
- 可选分片：`ASR_SEGMENT_SECONDS` 设置 >=10 时分段转写并合并。
- 多引擎顺序：智谱 ASR → OpenAI Whisper → 自定义 HTTP ASR。
- 重试：每个引擎请求失败自动重试 1 次（指数退避）。
- 熔断：同引擎连续失败达到阈值会短时间打开熔断，跳过该引擎。
- 结果过滤：`ASR_CONFIDENCE_MIN`（默认 0.55）+ 文本规则校验；不通过则报 `RESULT_*`。

## 返回结构

- `text`：成功时为真实转写文本；失败时为空字符串。
- `meta`：包含 `engine/endpoint/degraded/reason/errorCode/confidence/segments/latencyMs`。

## 前端展示

微课页将 `transcript_meta` 以提示条展示，不再把错误提示混在正文里。
兼容旧数据：若正文首行是旧版括号提示，会自动剥离为提示条。

## 配置项（环境变量）

- `ZHIPU_AI_API_KEY`：智谱（主引擎）
- `OPENAI_API_KEY`：OpenAI Whisper（备用引擎）
- `ASR_HTTP_ENDPOINTS`：自定义 HTTP ASR 备用（逗号分隔，POST `{endpoint}/transcribe`）
- `ASR_HTTP_API_KEY`：可选，给自定义引擎透传 `x-api-key`
- `ASR_DENOISE=1`：启用降噪预处理
- `ASR_SEGMENT_SECONDS=30`：启用分片转写
- `ASR_CONFIDENCE_MIN=0.55`：最低置信度阈值

## 兼容性

- `microcourse_jobs.transcript_meta` 新增列提供迁移；后端对“列不存在”做了兼容处理，不会导致旧库直接报错。

