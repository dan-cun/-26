type State = 'closed' | 'open' | 'half_open'

export class CircuitBreaker {
  private state: State = 'closed'
  private failures = 0
  private openedAt = 0
  private halfOpenInFlight = false

  constructor(
    private readonly failureThreshold: number,
    private readonly openMs: number,
  ) {}

  canRequest(now = Date.now()) {
    if (this.state === 'closed') return true
    if (this.state === 'open') {
      if (now - this.openedAt >= this.openMs) {
        this.state = 'half_open'
        this.halfOpenInFlight = true
        return true
      }
      return false
    }
    if (this.state === 'half_open') {
      if (this.halfOpenInFlight) return false
      this.halfOpenInFlight = true
      return true
    }
    return true
  }

  onSuccess() {
    this.failures = 0
    this.state = 'closed'
    this.halfOpenInFlight = false
  }

  onFailure(now = Date.now()) {
    if (this.state === 'half_open') {
      this.state = 'open'
      this.openedAt = now
      this.halfOpenInFlight = false
      this.failures = this.failureThreshold
      return
    }
    this.failures += 1
    if (this.failures >= this.failureThreshold) {
      this.state = 'open'
      this.openedAt = now
    }
  }

  snapshot() {
    return { state: this.state, failures: this.failures, openedAt: this.openedAt }
  }
}
