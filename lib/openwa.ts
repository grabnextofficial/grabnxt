import { getRequestContext } from '@cloudflare/next-on-pages'
import { executeQuery } from '@/lib/db'
import { DEFAULT_PAID_TEMPLATE, DEFAULT_PENDING_TEMPLATE } from '@/lib/whatsapp'

export interface OpenWAConfig {
  baseUrl: string
  apiKey: string
  sessionId: string
  enabled: boolean
  businessWhatsapp: string
  appUrl: string
  siteName: string
  paidTemplate: string
  pendingTemplate: string
  recoveryDiscountPercent: number
  source: 'database' | 'env' | 'mixed' | 'none'
  isDbConfigured: boolean
  isEnvConfigured: boolean
}

export interface NormalizedPhone {
  digits: string
  chatId: string
}

export interface OpenWASendResult {
  ok: boolean
  messageId?: string | null
  chatId?: string
  digits?: string
  error?: string
  skipped?: boolean
  statusCode?: number
}

function getEnv(key: string): string | undefined {
  try {
    const ctx = getRequestContext()
    return (ctx?.env as any)?.[key] ?? process.env[key]
  } catch {
    return process.env[key]
  }
}

/**
 * Schedules a non-blocking background task on Cloudflare Pages via ctx.waitUntil
 * so payment responses return immediately without blocking on OpenWA network calls.
 */
export function runInBackground(promise: Promise<unknown>): void {
  const safePromise = promise.catch((err) => {
    console.error('[Background Task Error]:', err)
  })
  try {
    const reqCtx = getRequestContext()
    if (reqCtx?.ctx && typeof reqCtx.ctx.waitUntil === 'function') {
      reqCtx.ctx.waitUntil(safePromise)
      return
    }
  } catch {
    // Fallback when running outside Cloudflare request context (e.g., next dev)
  }
  void safePromise
}

let _cachedConfig: OpenWAConfig | null = null
let _cachedConfigAt = 0
const CONFIG_CACHE_TTL_MS = 30_000

const _resolvedSessionCache = new Map<string, { id: string; expiresAt: number }>()

export function clearOpenWAConfigCache(): void {
  _cachedConfig = null
  _cachedConfigAt = 0
  _resolvedSessionCache.clear()
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/**
 * Resolves a session name (e.g. "grabnext") to its OpenWA UUID id if needed.
 * Uses zero extra requests when sessionId is already a UUID, and caches resolved mappings for 60s.
 */
async function resolveOpenWASessionId(config: OpenWAConfig): Promise<string> {
  const raw = (config.sessionId || '').trim()
  if (!raw) return ''
  if (UUID_REGEX.test(raw)) return raw

  const cacheKey = `${config.baseUrl}::${raw.toLowerCase()}`
  const cached = _resolvedSessionCache.get(cacheKey)
  if (cached && cached.expiresAt > Date.now()) {
    return cached.id
  }

  try {
    const res = await fetchWithTimeout(
      `${config.baseUrl}/api/sessions`,
      { method: 'GET', headers: { 'X-API-Key': config.apiKey } },
      8000
    )
    if (res.ok) {
      const data: any = await res.json().catch(() => null)
      const list = Array.isArray(data)
        ? data
        : Array.isArray(data?.sessions)
        ? data.sessions
        : Array.isArray(data?.data)
        ? data.data
        : Array.isArray(data?.value)
        ? data.value
        : []

      const match = list.find(
        (s: any) =>
          String(s.id || '').trim() === raw ||
          String(s.name || '').trim().toLowerCase() === raw.toLowerCase()
      )
      if (match?.id) {
        const resolvedId = String(match.id).trim()
        _resolvedSessionCache.set(cacheKey, { id: resolvedId, expiresAt: Date.now() + 60_000 })
        return resolvedId
      }
    }
  } catch (err) {
    console.warn('[OpenWA] Could not resolve session name to UUID:', err)
  }

  return raw
}

/**
 * Loads OpenWA server configuration with 30s in-memory caching to minimize D1 reads.
 * Precedence: Admin Panel DB settings > Environment Variables > Defaults.
 */
export async function getOpenWAConfig(forceRefresh = false): Promise<OpenWAConfig> {
  const now = Date.now()
  if (!forceRefresh && _cachedConfig && now - _cachedConfigAt < CONFIG_CACHE_TTL_MS) {
    return _cachedConfig
  }

  const envBaseUrl = (getEnv('OPENWA_BASE_URL') || '').trim().replace(/\/+$/, '')
  const envApiKey = (getEnv('OPENWA_API_KEY') || '').trim()
  const envSessionId = (getEnv('OPENWA_SESSION_ID') || '').trim()
  const envEnabled = (getEnv('WHATSAPP_DELIVERY_ENABLED') || '').trim().toLowerCase()
  const envWhatsapp = (getEnv('WHATSAPP_NUMBER') || getEnv('NEXT_PUBLIC_WHATSAPP_NUMBER') || '').trim()
  const envAppUrl = (getEnv('NEXT_PUBLIC_APP_URL') || '').trim().replace(/\/+$/, '')

  let dbBaseUrl = ''
  let dbApiKey = ''
  let dbSessionId = ''
  let dbEnabled = ''
  let dbWhatsapp = ''
  let dbAppUrl = ''
  let dbSiteName = ''
  let dbPaidTemplate = ''
  let dbPendingTemplate = ''
  let dbRecoveryDiscount = ''

  try {
    const rows = (await executeQuery(
      `SELECT key, value FROM settings WHERE key IN (
        'openwa_base_url',
        'openwa_api_key',
        'openwa_session_id',
        'whatsapp_delivery_enabled',
        'whatsapp_number',
        'app_url',
        'sender_name',
        'whatsapp_paid_template',
        'whatsapp_pending_template',
        'whatsapp_recovery_discount_percent'
      )`
    ).catch(() => [])) as any[]

    if (Array.isArray(rows)) {
      for (const r of rows) {
        const rawVal = String(r.value || '')
        const val = rawVal.trim()
        if (r.key === 'openwa_base_url') dbBaseUrl = val.replace(/\/+$/, '')
        if (r.key === 'openwa_api_key') dbApiKey = val
        if (r.key === 'openwa_session_id') dbSessionId = val
        if (r.key === 'whatsapp_delivery_enabled') dbEnabled = val.toLowerCase()
        if (r.key === 'whatsapp_number') dbWhatsapp = val
        if (r.key === 'app_url') dbAppUrl = val.replace(/\/+$/, '')
        if (r.key === 'sender_name') dbSiteName = val
        if (r.key === 'whatsapp_paid_template' && val) dbPaidTemplate = rawVal
        if (r.key === 'whatsapp_pending_template' && val) dbPendingTemplate = rawVal
        if (r.key === 'whatsapp_recovery_discount_percent') dbRecoveryDiscount = val
      }
    }
  } catch (err) {
    console.warn('[OpenWA] Could not read settings from DB:', err)
  }

  const baseUrl = dbBaseUrl || envBaseUrl
  const apiKey = dbApiKey || envApiKey
  const sessionId = dbSessionId || envSessionId
  const enabledStr = dbEnabled || envEnabled
  const enabled = enabledStr === 'true' || enabledStr === '1'
  const businessWhatsapp = (dbWhatsapp || envWhatsapp || '917500167987').replace(/[^0-9]/g, '')
  const appUrl = dbAppUrl || envAppUrl || 'https://grabnext.pages.dev'
  const siteName = dbSiteName || (getEnv('BREVO_SENDER_NAME') || '').trim() || 'GrabNext'
  const paidTemplate = dbPaidTemplate || DEFAULT_PAID_TEMPLATE
  const pendingTemplate = dbPendingTemplate || DEFAULT_PENDING_TEMPLATE
  const parsedDiscount = Number(dbRecoveryDiscount)
  const recoveryDiscountPercent =
    dbRecoveryDiscount !== '' && !isNaN(parsedDiscount) ? Math.max(0, Math.min(90, parsedDiscount)) : 10

  const isDbConfigured = Boolean(dbBaseUrl && dbApiKey && dbSessionId)
  const isEnvConfigured = Boolean(envBaseUrl && envApiKey && envSessionId)

  let source: OpenWAConfig['source'] = 'none'
  if (dbBaseUrl || dbApiKey || dbSessionId) {
    source = envBaseUrl || envApiKey || envSessionId ? 'mixed' : 'database'
  } else if (envBaseUrl || envApiKey || envSessionId) {
    source = 'env'
  }

  const config: OpenWAConfig = {
    baseUrl,
    apiKey,
    sessionId,
    enabled,
    businessWhatsapp,
    appUrl,
    siteName,
    paidTemplate,
    pendingTemplate,
    recoveryDiscountPercent,
    source,
    isDbConfigured,
    isEnvConfigured,
  }

  _cachedConfig = config
  _cachedConfigAt = now
  return config
}

/**
 * Normalizes a phone number into OpenWA digits + @c.us chatId format.
 * - Strips spaces, dashes, +, and punctuation
 * - Prepends 91 for 10-digit Indian mobiles (starting 6-9) or 11-digit 0-prefixed Indian mobiles
 * - Validates 11-15 digits
 */
export function normalizeWhatsAppPhone(rawPhone?: string | null): NormalizedPhone | null {
  if (!rawPhone) return null
  let digits = String(rawPhone).replace(/[^\d]/g, '')
  if (!digits) return null

  if (digits.length === 10 && /^[6-9]\d{9}$/.test(digits)) {
    digits = `91${digits}`
  } else if (digits.length === 11 && digits.startsWith('0') && /^[6-9]\d{9}$/.test(digits.slice(1))) {
    digits = `91${digits.slice(1)}`
  }

  if (digits.length < 11 || digits.length > 15 || digits.startsWith('0')) {
    return null
  }

  return {
    digits,
    chatId: `${digits}@c.us`,
  }
}

async function fetchWithTimeout(url: string, init: RequestInit, timeoutMs: number): Promise<Response> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    return await fetch(url, { ...init, signal: controller.signal })
  } finally {
    clearTimeout(timer)
  }
}

async function requestOpenWAWithRetry(
  url: string,
  init: RequestInit,
  timeoutMs: number
): Promise<{ ok: boolean; status: number; data: any; error?: string }> {
  let lastError = 'Unknown OpenWA error'
  let lastStatus = 0

  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetchWithTimeout(url, init, timeoutMs)
      lastStatus = res.status
      const text = await res.text()
      let data: any = null
      try {
        data = text ? JSON.parse(text) : null
      } catch {
        data = text
      }

      if (res.ok) {
        return { ok: true, status: res.status, data }
      }

      const detailText =
        typeof data === 'object' && data && Array.isArray(data.details)
          ? data.details.map((d: any) => d?.message || JSON.stringify(d)).join(', ')
          : typeof data === 'object' && data && typeof data.details === 'string'
          ? data.details
          : ''

      const baseMsg =
        (typeof data === 'object' && data && (data.error || data.message)) ||
        (typeof data === 'string' && data) ||
        `HTTP ${res.status}`

      lastError = detailText ? `${baseMsg}: ${detailText}` : String(baseMsg)

      // Retry only on transient 5xx responses
      if (res.status < 500 || attempt === 1) {
        return { ok: false, status: res.status, data, error: String(lastError) }
      }
    } catch (err: any) {
      lastError = err?.name === 'AbortError' ? `Request timed out after ${timeoutMs}ms` : err?.message || 'Network error'
      if (attempt === 1) {
        return { ok: false, status: lastStatus, data: null, error: String(lastError) }
      }
    }

    await new Promise((resolve) => setTimeout(resolve, 400))
  }

  return { ok: false, status: lastStatus, data: null, error: String(lastError) }
}

/**
 * Sends a plain-text WhatsApp message via OpenWA (/messages/send-text) with linkPreview: false.
 * Never throws unhandled errors.
 */
export async function sendWhatsAppText(params: {
  phone: string
  text: string
  timeoutMs?: number
  bypassEnabledCheck?: boolean
}): Promise<OpenWASendResult> {
  try {
    const config = await getOpenWAConfig()

    if (!params.bypassEnabledCheck && !config.enabled) {
      return { ok: false, skipped: true, error: 'WhatsApp delivery is disabled (WHATSAPP_DELIVERY_ENABLED !== true)' }
    }

    if (!config.baseUrl || !config.apiKey || !config.sessionId) {
      return { ok: false, error: 'OpenWA server URL, API key, or session ID is not configured' }
    }

    const normalized = normalizeWhatsAppPhone(params.phone)
    if (!normalized) {
      return { ok: false, error: `Invalid WhatsApp phone number: ${params.phone}` }
    }

    const safeText = String(params.text || '').trim().slice(0, 4096)
    if (!safeText) {
      return { ok: false, error: 'Message text cannot be empty' }
    }

    const resolvedSessionId = await resolveOpenWASessionId(config)
    const endpoint = `${config.baseUrl}/api/sessions/${encodeURIComponent(resolvedSessionId)}/messages/send-text`
    const result = await requestOpenWAWithRetry(
      endpoint,
      {
        method: 'POST',
        headers: {
          'X-API-Key': config.apiKey,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          chatId: normalized.chatId,
          text: safeText,
          linkPreview: false,
        }),
      },
      params.timeoutMs ?? 15000
    )

    if (!result.ok) {
      return {
        ok: false,
        chatId: normalized.chatId,
        digits: normalized.digits,
        statusCode: result.status,
        error: result.error || 'OpenWA send-text failed',
      }
    }

    const d = result.data
    const messageId =
      d?.messageId || d?.id || d?.key?.id || d?.data?.messageId || d?.data?.id || d?.result?.id || null

    return {
      ok: true,
      messageId: messageId ? String(messageId) : null,
      chatId: normalized.chatId,
      digits: normalized.digits,
      statusCode: result.status,
    }
  } catch (err: any) {
    return { ok: false, error: err?.message || 'Unexpected error sending WhatsApp message' }
  }
}

/**
 * Sends a document or image via OpenWA (/messages/send-document or /messages/send-image).
 * Never throws unhandled errors.
 */
export async function sendWhatsAppMedia(params: {
  phone: string
  url: string
  filename?: string
  caption?: string
  type?: 'document' | 'image'
  timeoutMs?: number
  bypassEnabledCheck?: boolean
}): Promise<OpenWASendResult> {
  try {
    const config = await getOpenWAConfig()

    if (!params.bypassEnabledCheck && !config.enabled) {
      return { ok: false, skipped: true, error: 'WhatsApp delivery is disabled' }
    }

    if (!config.baseUrl || !config.apiKey || !config.sessionId) {
      return { ok: false, error: 'OpenWA server URL, API key, or session ID is not configured' }
    }

    const normalized = normalizeWhatsAppPhone(params.phone)
    if (!normalized) {
      return { ok: false, error: `Invalid WhatsApp phone number: ${params.phone}` }
    }

    const resolvedSessionId = await resolveOpenWASessionId(config)
    const mediaAction = params.type === 'image' ? 'send-image' : 'send-document'
    const endpoint = `${config.baseUrl}/api/sessions/${encodeURIComponent(resolvedSessionId)}/messages/${mediaAction}`

    const body: Record<string, string> = {
      chatId: normalized.chatId,
      url: params.url,
    }
    if (params.filename) body.filename = params.filename
    if (params.caption) body.caption = params.caption.slice(0, 1024)

    const result = await requestOpenWAWithRetry(
      endpoint,
      {
        method: 'POST',
        headers: {
          'X-API-Key': config.apiKey,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(body),
      },
      params.timeoutMs ?? 20000
    )

    if (!result.ok) {
      return {
        ok: false,
        chatId: normalized.chatId,
        digits: normalized.digits,
        statusCode: result.status,
        error: result.error || `OpenWA ${mediaAction} failed`,
      }
    }

    const d = result.data
    const messageId =
      d?.messageId || d?.id || d?.key?.id || d?.data?.messageId || d?.data?.id || d?.result?.id || null

    return {
      ok: true,
      messageId: messageId ? String(messageId) : null,
      chatId: normalized.chatId,
      digits: normalized.digits,
      statusCode: result.status,
    }
  } catch (err: any) {
    return { ok: false, error: err?.message || 'Unexpected error sending WhatsApp media' }
  }
}

/**
 * Optional pre-check for whether a phone number is registered on WhatsApp.
 */
export async function checkWhatsAppContact(phone: string, timeoutMs = 8000): Promise<{
  ok: boolean
  exists?: boolean
  digits?: string
  error?: string
}> {
  try {
    const config = await getOpenWAConfig()
    if (!config.baseUrl || !config.apiKey || !config.sessionId) {
      return { ok: false, error: 'OpenWA not configured' }
    }
    const normalized = normalizeWhatsAppPhone(phone)
    if (!normalized) {
      return { ok: false, error: 'Invalid phone number' }
    }
    const resolvedSessionId = await resolveOpenWASessionId(config)
    const url = `${config.baseUrl}/api/sessions/${encodeURIComponent(resolvedSessionId)}/contacts/check/${normalized.digits}`
    const res = await fetchWithTimeout(
      url,
      {
        method: 'GET',
        headers: { 'X-API-Key': config.apiKey },
      },
      timeoutMs
    )
    const data: any = await res.json().catch(() => null)
    if (!res.ok) {
      return { ok: false, digits: normalized.digits, error: data?.error || `HTTP ${res.status}` }
    }
    const exists = Boolean(data?.exists ?? data?.registered ?? data?.onWhatsApp ?? data?.isRegistered ?? true)
    return { ok: true, exists, digits: normalized.digits }
  } catch (err: any) {
    return { ok: false, error: err?.message || 'Contact check failed' }
  }
}

/**
 * Checks OpenWA server readiness (/api/health/ready) and active sessions (/api/sessions).
 * Safe for Admin UI status panels (never returns apiKey).
 */
export async function getOpenWAHealth(forceRefresh = true) {
  const config = await getOpenWAConfig(forceRefresh)
  const maskedKey = config.apiKey
    ? config.apiKey.length > 8
      ? `${config.apiKey.slice(0, 4)}••••${config.apiKey.slice(-4)}`
      : '••••••••'
    : null

  const baseInfo = {
    configured: Boolean(config.baseUrl && config.apiKey && config.sessionId),
    enabled: config.enabled,
    source: config.source,
    baseUrl: config.baseUrl || null,
    sessionId: config.sessionId || null,
    hasApiKey: Boolean(config.apiKey),
    apiKeyMasked: maskedKey,
    businessWhatsapp: config.businessWhatsapp,
  }

  if (!config.baseUrl) {
    return {
      ...baseInfo,
      healthReady: false,
      sessions: [],
      matchedSession: null,
      error: 'OPENWA_BASE_URL is not configured',
    }
  }

  try {
    const [healthRes, sessionsRes] = await Promise.all([
      fetchWithTimeout(`${config.baseUrl}/api/health/ready`, { method: 'GET' }, 8000)
        .then(async (r) => ({ ok: r.ok, status: r.status, data: await r.json().catch(() => null) }))
        .catch((err) => ({ ok: false, status: 0, data: null, error: err?.message })),
      config.apiKey
        ? fetchWithTimeout(
            `${config.baseUrl}/api/sessions`,
            {
              method: 'GET',
              headers: { 'X-API-Key': config.apiKey },
            },
            8000
          )
            .then(async (r) => ({ ok: r.ok, status: r.status, data: await r.json().catch(() => null) }))
            .catch((err) => ({ ok: false, status: 0, data: null, error: err?.message }))
        : Promise.resolve({ ok: false, status: 0, data: null, error: 'OPENWA_API_KEY not set' }),
    ])

    const rawSessions = Array.isArray(sessionsRes.data)
      ? sessionsRes.data
      : Array.isArray(sessionsRes.data?.sessions)
      ? sessionsRes.data.sessions
      : Array.isArray(sessionsRes.data?.data)
      ? sessionsRes.data.data
      : Array.isArray(sessionsRes.data?.value)
      ? sessionsRes.data.value
      : []

    const sessions = rawSessions.map((s: any) => ({
      id: s.id || s.sessionId || '',
      name: s.name || null,
      status: s.status || s.state || (s.connected ? 'connected' : 'unknown'),
      phoneNumber: s.phoneNumber || s.phone || s.me?.id || null,
      pushName: s.pushName || s.name || null,
    }))

    const targetLower = (config.sessionId || '').trim().toLowerCase()
    const matchedSession =
      sessions.find(
        (s: any) =>
          (s.id && config.sessionId && s.id === config.sessionId) ||
          (s.name && targetLower && String(s.name).toLowerCase() === targetLower)
      ) || null

    return {
      ...baseInfo,
      healthReady: healthRes.ok,
      healthStatusCode: healthRes.status,
      healthData: healthRes.data,
      sessionsOk: sessionsRes.ok,
      sessionsStatusCode: sessionsRes.status,
      sessions,
      matchedSession,
      error: !healthRes.ok
        ? (healthRes as any).error || `Health check returned HTTP ${healthRes.status}`
        : !sessionsRes.ok
        ? (sessionsRes as any).error || `Sessions check returned HTTP ${sessionsRes.status}`
        : null,
    }
  } catch (err: any) {
    return {
      ...baseInfo,
      healthReady: false,
      sessions: [],
      matchedSession: null,
      error: err?.message || 'Failed to reach OpenWA server',
    }
  }
}
