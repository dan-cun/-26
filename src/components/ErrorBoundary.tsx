import React from 'react'

type Props = {
  name?: string
  fallback?: React.ReactNode
  children: React.ReactNode
}

type State = { hasError: boolean; message: string }

export default class ErrorBoundary extends React.Component<Props, State> {
  state: State = { hasError: false, message: '' }

  static getDerivedStateFromError(error: unknown): State {
    return { hasError: true, message: error instanceof Error ? error.message : String(error || 'Unknown error') }
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    try {
      console.error('[ErrorBoundary]', this.props.name || 'component', error, info)
    } catch { /* noop */ }
    try {
      fetch('/api/_dev/frontend-error', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: this.props.name || 'component',
          message: error.message || 'Unknown error',
          stack: String(error.stack || ''),
          componentStack: String(info.componentStack || ''),
          url: typeof location !== 'undefined' ? location.href : '',
          ts: new Date().toISOString(),
        }),
      }).catch(() => {})
    } catch { /* noop */ }
  }

  render() {
    if (this.state.hasError) {
      return (
        this.props.fallback || (
          <div className="rounded-2xl border border-red-100 bg-red-50 p-4 text-sm text-red-700">
            组件渲染失败：{this.props.name || '未知组件'}（{this.state.message}）
          </div>
        )
      )
    }
    return this.props.children
  }
}

