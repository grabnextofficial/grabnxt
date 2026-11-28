/**
 * Cloudflare Cache API (caches.default) helper for Edge runtime.
 * Falls back transparently when running outside Cloudflare Workers/Pages (e.g. local `next dev`).
 */

export const CACHE_KEYS = {
  ACTIVE_PIXELS: 'https://cache.grabnext.internal/v1/pixels/active',
  PRIMARY_FB_PIXEL: 'https://cache.grabnext.internal/v1/pixels/primary-fb',
  HOME_DATA: 'https://cache.grabnext.internal/v1/home-data',
  ADMIN_STATS: 'https://cache.grabnext.internal/v1/admin/stats',
} as const

function getDefaultCache(): Cache | null {
  try {
    if (typeof caches !== 'undefined' && (caches as any).default) {
      return (caches as any).default as Cache
    }
  } catch {
    // Cache API unavailable in local Node runtime
  }
  return null
}

export async function getCachedJson<T>(
  cacheKey: string,
  ttlSeconds: number,
  fetcher: () => Promise<T>,
  options?: {
    bypass?: boolean
    shouldCache?: (value: T) => boolean
  }
): Promise<T> {
  const cache = options?.bypass ? null : getDefaultCache()

  if (cache) {
    try {
      const hit = await cache.match(cacheKey)
      if (hit) {
        return (await hit.json()) as T
      }
    } catch {
      // Fall through to live fetch on cache read error
    }
  }

  const fresh = await fetcher()

  const cacheForPut = getDefaultCache()
  const allowCache = options?.shouldCache ? options.shouldCache(fresh) : true
  if (cacheForPut && allowCache) {
    try {
      const response = new Response(JSON.stringify(fresh), {
        headers: {
          'Content-Type': 'application/json',
          'Cache-Control': `public, max-age=${ttlSeconds}`,
        },
      })
      await cacheForPut.put(cacheKey, response)
    } catch {
      // Never fail request if cache write errors
    }
  }

  return fresh
}

export async function invalidateEdgeCache(cacheKeys: string[]): Promise<void> {
  const cache = getDefaultCache()
  if (!cache || cacheKeys.length === 0) return

  await Promise.allSettled(
    cacheKeys.map((key) => cache.delete(key))
  )
}
