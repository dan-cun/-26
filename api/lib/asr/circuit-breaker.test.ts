import { describe, expect, it } from 'vitest'
import { CircuitBreaker } from './circuit-breaker.js'

describe('CircuitBreaker', () => {
  it('opens after threshold and recovers after openMs', () => {
    const b = new CircuitBreaker(2, 1000)
    expect(b.canRequest(0)).toBe(true)
    b.onFailure(0)
    expect(b.snapshot().state).toBe('closed')
    b.onFailure(0)
    expect(b.snapshot().state).toBe('open')
    expect(b.canRequest(500)).toBe(false)
    expect(b.canRequest(1200)).toBe(true)
    expect(b.snapshot().state).toBe('half_open')
    b.onSuccess()
    expect(b.snapshot().state).toBe('closed')
  })

  it('half-open allows one in-flight request', () => {
    const b = new CircuitBreaker(1, 10)
    b.onFailure(0)
    expect(b.snapshot().state).toBe('open')
    expect(b.canRequest(20)).toBe(true)
    expect(b.canRequest(20)).toBe(false)
  })
})

