import { executeQuery } from '@/lib/db'
import { createDownloadToken } from '@/lib/session'
import {
  getOpenWAConfig,
  normalizeWhatsAppPhone,
  sendWhatsAppText,
  runInBackground,
} from '@/lib/openwa'

export interface ResolvedDownloadLink {
  productId: string
  productTitle: string
  assetName: string
  url: string
  setupNote?: string | null
}

export interface WhatsAppDeliveryResult {
  ok: boolean
  orderId: string
  status: 'sent' | 'failed' | 'skipped' | 'already_sent' | 'processing'
  messageId?: string | null
  phone?: string | null
  error?: string | null
}

/**
 * Strips double-asterisks and emoji/pictograph symbols to match the WhatsApp AI support bot plain-text style.
 */
export function sanitizePlainWhatsAppText(input: string): string {
  return String(input || '')
    .replace(/\*\*/g, '')
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{200D}]/gu, '')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

function parseOrderItems(rawItems: any): any[] {
  if (Array.isArray(rawItems)) return rawItems
  if (typeof rawItems === 'string' && rawItems.trim()) {
    try {
      const parsed = JSON.parse(rawItems)
      return Array.isArray(parsed) ? parsed : []
    } catch {
      return []
    }
  }
  return []
}

function parseProductAssets(rawDownloadUrl: any, fallbackTitle: string): any[] {
  if (!rawDownloadUrl) return []
  if (Array.isArray(rawDownloadUrl)) return rawDownloadUrl
  if (typeof rawDownloadUrl === 'string' && rawDownloadUrl.trim()) {
    try {
      const parsed = JSON.parse(rawDownloadUrl)
      if (Array.isArray(parsed)) return parsed
    } catch {
      return [
        {
          id: 'legacy',
          name: fallbackTitle,
          type: 'file',
          provider: 'external',
          url: rawDownloadUrl.trim(),
        },
      ]
    }
  }
  return []
}

function extractSetupNotes(productsMap: Record<string, any>, items: any[]): string[] {
  const seen = new Set<string>()
  const notes: string[] = []
  for (const item of items) {
    const pId = item.productId || item.id
    const prod = productsMap[pId]
    const note = prod?.setupNote ? String(prod.setupNote).trim() : ''
    if (note && !seen.has(note)) {
      seen.add(note)
      // Keep to 1-2 short lines
      const shortLines = note
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean)
        .slice(0, 2)
        .join(' ')
      if (shortLines) notes.push(shortLines.slice(0, 220))
    }
  }
  return notes
}

/**
 * Resolves all download links and setup notes for an order using a single batch product query.
 */
export async function resolveOrderDownloadLinks(order: any, appUrl: string): Promise<{
  items: any[]
  productNames: string
  links: ResolvedDownloadLink[]
  setupNotes: string[]
}> {
  const items = parseOrderItems(order.items)
  const productIds = Array.from(
    new Set(items.map((it: any) => it.productId || it.id).filter(Boolean).map(String))
  )

  const productsMap: Record<string, any> = {}
  if (productIds.length > 0) {
    const placeholders = productIds.map(() => '?').join(',')
    let rows: any[] = []
    try {
      rows = (await executeQuery(
        `SELECT id, title, downloadUrl, setupNote FROM products WHERE id IN (${placeholders})`,
        productIds
      )) as any[]
    } catch {
      rows = (await executeQuery(
        `SELECT id, title, downloadUrl FROM products WHERE id IN (${placeholders})`,
        productIds
      ).catch(() => [])) as any[]
    }
    if (Array.isArray(rows)) {
      for (const p of rows) {
        productsMap[p.id] = p
      }
    }
  }

  const cleanAppUrl = appUrl.replace(/\/+$/, '')
  const links: ResolvedDownloadLink[] = []

  for (const item of items) {
    const pId = String(item.productId || item.id || '')
    const product = productsMap[pId] || {}
    const title = String(item.title || product.title || 'Digital Product').trim()
    const assets = parseProductAssets(product.downloadUrl || item.downloadUrl, title)

    if (assets.length > 0) {
      for (const asset of assets) {
        const isLegacy = asset.id === 'legacy'
        const isDirectExternal =
          (asset.provider === 'external' || asset.type === 'link') &&
          typeof asset.url === 'string' &&
          asset.url.trim().startsWith('http')

        let resolvedUrl = ''
        if (isLegacy || isDirectExternal) {
          resolvedUrl = String(asset.url || '').trim()
        } else if (pId && asset.id) {
          const token = await createDownloadToken({
            orderId: String(order.id),
            productId: pId,
            assetId: String(asset.id),
          })
          resolvedUrl = `${cleanAppUrl}/api/user/secure-asset?productId=${encodeURIComponent(pId)}&assetId=${encodeURIComponent(String(asset.id))}&token=${encodeURIComponent(token)}`
        }

        if (resolvedUrl) {
          links.push({
            productId: pId,
            productTitle: title,
            assetName: String(asset.name || title).trim(),
            url: resolvedUrl,
            setupNote: product.setupNote || null,
          })
        }
      }
    } else {
      links.push({
        productId: pId,
        productTitle: title,
        assetName: `${title} Access Page`,
        url: `${cleanAppUrl}/checkout/success?orderId=${encodeURIComponent(String(order.id))}`,
        setupNote: product.setupNote || null,
      })
    }
  }

  const productNames =
    items.map((it: any) => it.title || productsMap[it.productId || it.id]?.title).filter(Boolean).join(', ') ||
    'Digital Product'

  const setupNotes = extractSetupNotes(productsMap, items)

  return { items, productNames, links, setupNotes }
}

/**
 * Builds the plain-text Hinglish/English WhatsApp product delivery message (NO emojis, NO **).
 */
export function buildOrderDeliveryMessage(params: {
  customerName: string
  orderId: string
  productNames: string
  links: ResolvedDownloadLink[]
  setupNotes?: string[]
}): string {
  const name = (params.customerName || 'Customer').trim()
  const lines: string[] = [
    `Namaste ${name} ji,`,
    '',
    'GrabNext par aapka payment confirm ho gaya hai.',
    `Order ID: ${params.orderId}`,
    `Product: ${params.productNames}`,
    '',
    'Aapke download link(s) yahan hain:',
  ]

  if (params.links.length === 1) {
    lines.push(params.links[0].url)
  } else {
    params.links.forEach((l, idx) => {
      const label = l.assetName || l.productTitle || `File ${idx + 1}`
      lines.push(`${idx + 1}. ${label}: ${l.url}`)
    })
  }

  lines.push('')
  if (params.setupNotes && params.setupNotes.length > 0) {
    lines.push(`Setup Note: ${params.setupNotes.join(' | ')}`)
  } else {
    lines.push('Note: Kisi login ki zaroorat nahi hai. Upar diye gaye link par click karke aap turant download aur access kar sakte hain.')
  }

  lines.push('')
  lines.push('Setup ya link me koi bhi help chahiye ho to yahin WhatsApp par message kar sakte ho.')

  return sanitizePlainWhatsAppText(lines.join('\n'))
}

/**
 * Builds the polite plain-text abandoned/pending order reminder (NO emojis, NO **).
 */
export function buildOrderRecoveryMessage(params: {
  customerName: string
  orderId: string
  productNames: string
  checkoutUrl: string
  couponCode?: string | null
  discountPercent?: number | null
}): string {
  const name = (params.customerName || 'Customer').trim()
  const lines: string[] = [
    `Namaste ${name} ji,`,
    '',
    `Aapka GrabNext par order ${params.orderId} (${params.productNames}) incomplete reh gaya tha.`,
    'Aap bina login kiye neeche diye link par click karke apna order complete kar sakte hain:',
    params.checkoutUrl,
  ]

  if (params.couponCode) {
    lines.push('')
    lines.push(`Active Offer: Checkout par code ${params.couponCode} apply hai / use kar sakte hain.`)
  } else if (params.discountPercent && params.discountPercent > 0) {
    lines.push('')
    lines.push(`Special Offer: Is link se complete karne par aapko ${params.discountPercent}% extra discount milega.`)
  }

  lines.push('')
  lines.push('Payment ke baad download link turant mil jayega. Koi bhi sawaal ho to yahin message kar sakte ho.')

  return sanitizePlainWhatsAppText(lines.join('\n'))
}

async function updateOrderWhatsAppColumns(orderId: string, fields: {
  status: 'sent' | 'failed' | 'skipped'
  sentAt?: number | null
  messageId?: string | null
  error?: string | null
  overridePhone?: string | null
}): Promise<void> {
  const now = Date.now()
  try {
    if (fields.overridePhone) {
      await executeQuery(
        `UPDATE orders
         SET whatsappStatus = ?, whatsappSentAt = ?, whatsappMessageId = ?, whatsappError = ?, userPhone = ?, updatedAt = ?
         WHERE id = ?`,
        [
          fields.status,
          fields.sentAt ?? null,
          fields.messageId ?? null,
          fields.error ? fields.error.slice(0, 500) : null,
          fields.overridePhone,
          now,
          orderId,
        ]
      )
    } else {
      await executeQuery(
        `UPDATE orders
         SET whatsappStatus = ?, whatsappSentAt = ?, whatsappMessageId = ?, whatsappError = ?, updatedAt = ?
         WHERE id = ?`,
        [
          fields.status,
          fields.sentAt ?? null,
          fields.messageId ?? null,
          fields.error ? fields.error.slice(0, 500) : null,
          now,
          orderId,
        ]
      )
    }
  } catch (err: any) {
    // Gracefully handle DBs that haven't run /api/init migration yet
    console.warn(`[WhatsApp Delivery] Could not update whatsappStatus on ${orderId}:`, err?.message)
  }
}

/**
 * Atomically claims and delivers digital product links to customer's WhatsApp via OpenWA.
 * Safe against concurrent webhook + verify calls, never throws.
 */
export async function deliverOrderOnWhatsApp(
  orderId: string,
  options?: {
    forceResend?: boolean
    overridePhone?: string
    customMessage?: string
  }
): Promise<WhatsAppDeliveryResult> {
  try {
    if (!orderId) {
      return { ok: false, orderId: '', status: 'failed', error: 'Order ID is required' }
    }

    const config = await getOpenWAConfig(Boolean(options?.forceResend))

    // 1. Feature toggle check for automatic deliveries
    if (!options?.forceResend && !config.enabled) {
      await updateOrderWhatsAppColumns(orderId, {
        status: 'skipped',
        error: 'WhatsApp delivery disabled',
      })
      return {
        ok: false,
        orderId,
        status: 'skipped',
        error: 'WhatsApp delivery disabled',
      }
    }

    if (!config.baseUrl || !config.apiKey || !config.sessionId) {
      const errMsg = 'OpenWA server URL, API key, or session ID not configured'
      if (!options?.forceResend) {
        await updateOrderWhatsAppColumns(orderId, {
          status: 'skipped',
          error: errMsg,
        })
        return { ok: false, orderId, status: 'skipped', error: errMsg }
      }
      return { ok: false, orderId, status: 'failed', error: errMsg }
    }

    // 2. Atomic Idempotency Claim (only for automatic delivery; forceResend bypasses)
    if (!options?.forceResend) {
      const now = Date.now()
      try {
        const claimRes: any = await executeQuery(
          `UPDATE orders
           SET whatsappStatus = 'processing', updatedAt = ?
           WHERE id = ?
             AND status IN ('paid', 'completed')
             AND COALESCE(whatsappStatus, 'pending') NOT IN ('sent', 'processing')`,
          [now, orderId]
        )

        const changes = claimRes?.meta?.changes ?? claimRes?.changes
        if (typeof changes === 'number' && changes === 0) {
          return {
            ok: true,
            orderId,
            status: 'already_sent',
          }
        }
      } catch (claimErr: any) {
        // Fallback if columns are not yet migrated: check status normally, don't crash checkout
        console.warn(`[WhatsApp Delivery] Atomic claim skipped/fallback for ${orderId}:`, claimErr?.message)
      }
    }

    // 3. Fetch order + fallback user details in 1 query
    const orderRows = (await executeQuery(
      `SELECT o.*, u.displayName AS u_name, u.email AS u_email, u.phone AS u_phone
       FROM orders o
       LEFT JOIN users u ON o.userId = u.uid
       WHERE o.id = ? LIMIT 1`,
      [orderId]
    )) as any[]

    if (!Array.isArray(orderRows) || orderRows.length === 0) {
      return { ok: false, orderId, status: 'failed', error: 'Order not found' }
    }

    const order = orderRows[0]
    const isPaid = order.status === 'paid' || order.status === 'completed'
    if (!isPaid) {
      return { ok: false, orderId, status: 'skipped', error: `Order status is ${order.status}` }
    }

    // Double-check in case DB worker proxy didn't report meta.changes
    if (!options?.forceResend && order.whatsappStatus === 'sent') {
      return { ok: true, orderId, status: 'already_sent', messageId: order.whatsappMessageId || null }
    }

    // 4. Normalize phone
    const rawPhone = options?.overridePhone?.trim() || order.userPhone || order.u_phone || ''
    const normalized = normalizeWhatsAppPhone(rawPhone)
    if (!normalized) {
      const errMsg = rawPhone
        ? `Invalid WhatsApp phone number: ${rawPhone}`
        : 'Customer phone number missing on order'
      await updateOrderWhatsAppColumns(orderId, {
        status: 'failed',
        error: errMsg,
      })
      return { ok: false, orderId, status: 'failed', error: errMsg }
    }

    // 5. Resolve download links and build clean plain-text message
    const customerName = order.userName || order.u_name || 'Customer'
    let messageText = options?.customMessage ? sanitizePlainWhatsAppText(options.customMessage) : ''

    if (!messageText) {
      const resolved = await resolveOrderDownloadLinks(order, config.appUrl)
      messageText = buildOrderDeliveryMessage({
        customerName,
        orderId: String(order.id),
        productNames: resolved.productNames,
        links: resolved.links,
        setupNotes: resolved.setupNotes,
      })
    }

    // 6. Send via OpenWA
    const sendRes = await sendWhatsAppText({
      phone: normalized.digits,
      text: messageText,
      timeoutMs: 15000,
      bypassEnabledCheck: Boolean(options?.forceResend),
    })

    if (!sendRes.ok) {
      await updateOrderWhatsAppColumns(orderId, {
        status: 'failed',
        error: sendRes.error || 'Failed to send WhatsApp message',
        overridePhone: options?.overridePhone?.trim() || null,
      })
      return {
        ok: false,
        orderId,
        status: 'failed',
        phone: normalized.digits,
        error: sendRes.error || 'Failed to send WhatsApp message',
      }
    }

    const sentAt = Date.now()
    await updateOrderWhatsAppColumns(orderId, {
      status: 'sent',
      sentAt,
      messageId: sendRes.messageId || null,
      error: null,
      overridePhone: options?.overridePhone?.trim() || null,
    })

    return {
      ok: true,
      orderId,
      status: 'sent',
      messageId: sendRes.messageId || null,
      phone: normalized.digits,
    }
  } catch (err: any) {
    console.error(`[WhatsApp Delivery] Unexpected error for ${orderId}:`, err)
    await updateOrderWhatsAppColumns(orderId, {
      status: 'failed',
      error: err?.message || 'Unexpected error',
    }).catch(() => {})
    return {
      ok: false,
      orderId,
      status: 'failed',
      error: err?.message || 'Unexpected error',
    }
  }
}

/**
 * Schedules non-blocking automatic WhatsApp delivery after an order transitions to paid/completed.
 */
export function triggerWhatsAppDeliveryAsync(orderId: string): void {
  if (!orderId) return
  runInBackground(deliverOrderOnWhatsApp(orderId))
}
