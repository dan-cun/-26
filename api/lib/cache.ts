import Redis from 'ioredis'

let client: Redis | null = null

export function getRedisClient() {
  if (client) return client
  const redisUrl = process.env.REDIS_URL || ''
  if (!redisUrl) return null
  try {
    client = new Redis(redisUrl, {
      maxRetriesPerRequest: 2,
      enableAutoPipelining: true,
      lazyConnect: true,
    })
    client.connect().catch(() => {
      client = null
    })
    return client
  } catch {
    return null
  }
}

export async function cacheSetJSON(key: string, value: unknown, ttlSec = 3600) {
  const redis = getRedisClient()
  if (!redis) return false
  try {
    await redis.set(key, JSON.stringify(value), 'EX', ttlSec)
    return true
  } catch {
    return false
  }
}

export async function cacheGetJSON<T = unknown>(key: string): Promise<T | null> {
  const redis = getRedisClient()
  if (!redis) return null
  try {
    const raw = await redis.get(key)
    if (!raw) return null
    return JSON.parse(raw) as T
  } catch {
    return null
  }
}
