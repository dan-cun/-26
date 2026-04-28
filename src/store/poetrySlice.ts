import { createAsyncThunk, createSlice, PayloadAction } from '@reduxjs/toolkit'

export type PoetId = string

export type PeriodId = string

export type PoetryPoint = {
  id: string
  periodId: PeriodId
  periodLabel: string
  place: string
  modernName?: string
  title: string
  adYear: number
  age?: number
  intro: string
  lat: number
  lon: number
  hintKeywords: string[]
}

export type PoetProfile = {
  poetId: string
  poetName: string
  dynasty: string
  birthYear: number
  mapImage: string
  periods: Array<{ id: string; label: string }>
  points: PoetryPoint[]
}

export type ChatMessage = { id: string; role: 'user' | 'assistant'; content: string; createdAt: number }

export type MapBounds = {
  lonMin: number
  lonMax: number
  latMin: number
  latMax: number
  description: string
}

export const DEFAULT_MAP_BOUNDS: MapBounds = {
  lonMin: 72,
  lonMax: 133.5,
  latMin: 17,
  latMax: 51,
  description: '中国全境',
}

export type PoetryState = {
  userId: string
  poetId: PoetId
  selectedPeriodId: PeriodId
  activatedPointIds: string[]
  activePointId: string | null
  chatsByPointId: Record<string, ChatMessage[]>
  sending: boolean
  sendError: string | null
  mapImageUrl: string | null
  mapBounds: MapBounds
  analyzingMap: boolean
  analyzeMapError: string | null
  dynamicProfile: PoetProfile | null
  generatingProfile: boolean
  generateProfileError: string | null
}

function getOrCreateUserId() {
  const key = 'poetry_user_id'
  const existing = localStorage.getItem(key)
  if (existing) return existing
  const id = `u_${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`
  localStorage.setItem(key, id)
  return id
}

export const fetchProgress = createAsyncThunk('poetry/fetchProgress', async (poetId: PoetId, { getState }) => {
  const state = getState() as { poetry: PoetryState }
  const userId = state.poetry.userId
  const res = await fetch(`/api/poet/progress?userId=${encodeURIComponent(userId)}&poetId=${encodeURIComponent(poetId)}`).then((r) => r.json())
  if (!res?.success) throw new Error(res?.error || 'fetchProgress failed')
  return res.data as { activated_point_ids: string[] }
})

export const fetchHistory = createAsyncThunk(
  'poetry/fetchHistory',
  async ({ poetId, pointId }: { poetId: PoetId; pointId: string }, { getState }) => {
    const state = getState() as { poetry: PoetryState }
    const userId = state.poetry.userId
    const res = await fetch(
      `/api/poet/history?userId=${encodeURIComponent(userId)}&poetId=${encodeURIComponent(poetId)}&pointId=${encodeURIComponent(pointId)}`,
    ).then((r) => r.json())
    if (!res?.success) throw new Error(res?.error || 'fetchHistory failed')
    return { pointId, messages: res.data as Array<{ role: 'user' | 'assistant'; content: string; created_at: string }> }
  },
)

export const activatePoint = createAsyncThunk(
  'poetry/activatePoint',
  async ({ poetId, pointId }: { poetId: PoetId; pointId: string }, { getState }) => {
    const state = getState() as { poetry: PoetryState }
    const userId = state.poetry.userId
    const res = await fetch('/api/poet/activate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId, poetId, pointId }),
    }).then((r) => r.json())
    if (!res?.success) throw new Error(res?.error || 'activate failed')
    return res.data as { activated_point_ids: string[] }
  },
)

export const streamChat = createAsyncThunk(
  'poetry/streamChat',
  async (
    {
      poetId,
      poetName,
      dynasty,
      point,
      userText,
      temperature,
      maxTokens,
    }: {
      poetId: PoetId
      poetName?: string
      dynasty?: string
      point: { id: string; period: string; place: string; title: string; adYear: number; age: number; intro: string; hintKeywords: string[] }
      userText: string
      temperature: number
      maxTokens: number
    },
    { getState, dispatch },
  ) => {
    const state = getState() as { poetry: PoetryState }
    const userId = state.poetry.userId
    const pointId = point.id

    const userMsgId = `m_${Date.now()}_${Math.random().toString(36).slice(2)}`
    dispatch(poetrySlice.actions.addMessage({ pointId, message: { id: userMsgId, role: 'user', content: userText, createdAt: Date.now() } }))

    const assistantMsgId = `a_${Date.now()}_${Math.random().toString(36).slice(2)}`
    dispatch(poetrySlice.actions.addMessage({ pointId, message: { id: assistantMsgId, role: 'assistant', content: '', createdAt: Date.now() } }))

    const messages = (state.poetry.chatsByPointId[pointId] || [])
      .filter((m) => m.content.length > 0)
      .map((m) => ({ role: m.role, content: m.content }))
    const body = {
      userId,
      poetId,
      poetName,
      dynasty,
      point,
      messages: [...messages, { role: 'user', content: userText }],
      temperature,
      max_tokens: maxTokens,
    }

    const resp = await fetch('/api/poet/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })

    if (!resp.ok || !resp.body) {
      throw new Error(`chat http ${resp.status}`)
    }

    const reader = resp.body.getReader()
    const decoder = new TextDecoder('utf-8')
    let buffer = ''

    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      buffer += decoder.decode(value, { stream: true })

      const parts = buffer.split('\n\n')
      buffer = parts.pop() || ''

      for (const part of parts) {
        const line = part
          .split('\n')
          .map((x) => x.trim())
          .find((x) => x.startsWith('data:'))
        if (!line) continue
        const jsonStr = line.slice(5).trim()
        if (!jsonStr) continue
        try {
          const payload = JSON.parse(jsonStr)
          if (payload.delta) {
            dispatch(poetrySlice.actions.appendAssistantDelta({ pointId, messageId: assistantMsgId, delta: payload.delta as string }))
          }
        } catch { /* noop */ }
      }
    }

    return { ok: true }
  },
)

export const generatePoetProfile = createAsyncThunk('poetry/generatePoetProfile', async (poetName: string) => {
  const res = await fetch('/api/poet/generate-profile', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ poetName }),
  })
  const json = await res.json()
  if (!json?.success) throw new Error(json?.error || '生成诗人生平失败')
  return json.data as {
    poetId: string
    poetName: string
    dynasty: string
    birthYear: number
    periods: Array<{ id: string; label: string }>
    points: Array<{
      id: string
      periodId: string
      periodLabel: string
      place: string
      title: string
      adYear: number
      age?: number
      intro: string
      lat: number
      lon: number
      hintKeywords: string[]
    }>
  }
})

export const analyzeMapByUrl = createAsyncThunk('poetry/analyzeMapByUrl', async (imageUrl: string) => {
  console.log('[analyzeMapByUrl] 开始获取图片:', imageUrl)
  const t0 = Date.now()
  const resp = await fetch(imageUrl)
  const blob = await resp.blob()
  console.log('[analyzeMapByUrl] 图片大小:', (blob.size / 1024).toFixed(1), 'KB, 类型:', blob.type)
  const file = new File([blob], 'map.jpg', { type: blob.type || 'image/jpeg' })
  const formData = new FormData()
  formData.append('image', file)
  console.log('[analyzeMapByUrl] 发送至 /api/poet/analyze-map …')
  const res = await fetch('/api/poet/analyze-map', { method: 'POST', body: formData })
  const json = await res.json()
  const elapsed = ((Date.now() - t0) / 1000).toFixed(1)
  if (!json?.success) {
    console.error(`[analyzeMapByUrl] 失败 (${elapsed}s):`, json?.error)
    throw new Error(json?.error || '地图分析失败')
  }
  console.log(`[analyzeMapByUrl] 成功 (${elapsed}s):`, json.data)
  return json.data as MapBounds
})

export const analyzeMapImage = createAsyncThunk('poetry/analyzeMapImage', async (file: File) => {
  console.log('[analyzeMapImage] 上传文件:', file.name, (file.size / 1024).toFixed(1), 'KB')
  const t0 = Date.now()
  const formData = new FormData()
  formData.append('image', file)
  const res = await fetch('/api/poet/analyze-map', { method: 'POST', body: formData })
  const json = await res.json()
  const elapsed = ((Date.now() - t0) / 1000).toFixed(1)
  if (!json?.success) {
    console.error(`[analyzeMapImage] 失败 (${elapsed}s):`, json?.error)
    throw new Error(json?.error || '地图分析失败')
  }
  console.log(`[analyzeMapImage] 成功 (${elapsed}s):`, json.data)
  return json.data as MapBounds
})

const initialState: PoetryState = {
  userId: typeof window !== 'undefined' ? getOrCreateUserId() : 'u_server',
  poetId: 'libai',
  selectedPeriodId: 'born_shu',
  activatedPointIds: [],
  activePointId: null,
  chatsByPointId: {},
  sending: false,
  sendError: null,
  mapImageUrl: null,
  mapBounds: DEFAULT_MAP_BOUNDS,
  analyzingMap: false,
  analyzeMapError: null,
  dynamicProfile: null,
  generatingProfile: false,
  generateProfileError: null,
}

export const poetrySlice = createSlice({
  name: 'poetry',
  initialState,
  reducers: {
    setSelectedPeriod(state, action: PayloadAction<PeriodId>) {
      state.selectedPeriodId = action.payload
    },
    setActivePoint(state, action: PayloadAction<string | null>) {
      state.activePointId = action.payload
    },
    addMessage(state, action: PayloadAction<{ pointId: string; message: ChatMessage }>) {
      const { pointId, message } = action.payload
      state.chatsByPointId[pointId] = [...(state.chatsByPointId[pointId] || []), message]
    },
    appendAssistantDelta(state, action: PayloadAction<{ pointId: string; messageId: string; delta: string }>) {
      const { pointId, messageId, delta } = action.payload
      const list = state.chatsByPointId[pointId] || []
      const idx = list.findIndex((m) => m.id === messageId)
      if (idx >= 0) {
        list[idx] = { ...list[idx], content: list[idx].content + delta }
        state.chatsByPointId[pointId] = [...list]
      }
    },
    setMapImage(state, action: PayloadAction<string | null>) {
      state.mapImageUrl = action.payload
    },
    setMapBounds(state, action: PayloadAction<MapBounds>) {
      state.mapBounds = action.payload
    },
    resetMap(state) {
      state.mapImageUrl = null
      state.mapBounds = DEFAULT_MAP_BOUNDS
      state.analyzeMapError = null
    },
    setDynamicProfile(state, action: PayloadAction<PoetProfile | null>) {
      state.dynamicProfile = action.payload
    },
    setPoetId(state, action: PayloadAction<string>) {
      state.poetId = action.payload
    },
  },
  extraReducers: (builder) => {
    builder.addCase(fetchProgress.fulfilled, (state, action) => {
      state.activatedPointIds = action.payload.activated_point_ids || []
    })
    builder.addCase(fetchHistory.fulfilled, (state, action) => {
      const { pointId, messages } = action.payload
      state.chatsByPointId[pointId] = messages.map((m, i) => ({
        id: `h_${pointId}_${i}`,
        role: m.role,
        content: m.content,
        createdAt: new Date(m.created_at).getTime(),
      }))
    })
    builder.addCase(activatePoint.fulfilled, (state, action) => {
      state.activatedPointIds = action.payload.activated_point_ids || []
    })
    builder.addCase(streamChat.pending, (state) => {
      state.sending = true
      state.sendError = null
    })
    builder.addCase(streamChat.fulfilled, (state) => {
      state.sending = false
    })
    builder.addCase(streamChat.rejected, (state, action) => {
      state.sending = false
      state.sendError = action.error.message || 'chat failed'
    })
    builder.addCase(analyzeMapImage.pending, (state) => {
      state.analyzingMap = true
      state.analyzeMapError = null
    })
    builder.addCase(analyzeMapImage.fulfilled, (state, action) => {
      state.analyzingMap = false
      state.mapBounds = action.payload
    })
    builder.addCase(analyzeMapImage.rejected, (state, action) => {
      state.analyzingMap = false
      state.analyzeMapError = action.error.message || '地图分析失败'
    })
    builder.addCase(analyzeMapByUrl.pending, (state) => {
      state.analyzingMap = true
      state.analyzeMapError = null
    })
    builder.addCase(analyzeMapByUrl.fulfilled, (state, action) => {
      state.analyzingMap = false
      state.mapBounds = action.payload
    })
    builder.addCase(analyzeMapByUrl.rejected, (state, action) => {
      state.analyzingMap = false
      state.analyzeMapError = action.error.message || '地图分析失败'
    })
    builder.addCase(generatePoetProfile.pending, (state) => {
      state.generatingProfile = true
      state.generateProfileError = null
    })
    builder.addCase(generatePoetProfile.fulfilled, (state) => {
      state.generatingProfile = false
    })
    builder.addCase(generatePoetProfile.rejected, (state, action) => {
      state.generatingProfile = false
      state.generateProfileError = action.error.message || '生成失败'
    })
  },
})

export const poetryActions = poetrySlice.actions
