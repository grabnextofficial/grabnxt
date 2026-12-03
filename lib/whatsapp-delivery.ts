import { executeQuery } from '@/lib/db'
import { createDownloadToken } from '@/lib/session'
import { DEFAULT_PAID_TEMPLATE, DEFAULT_PENDING_TEMPLATE } from '@/lib/whatsapp'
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
 * Formats an order paid/delivery message using the Admin's saved WhatsApp Paid Template.
 */
export function buildOrderDeliveryMessage(params: {
  template?: string | null
  customerName: string
  orderId: string
  productNames: string
  totalAmount?: number
  links: ResolvedDownloadLink[]
  setupNotes?: string[]
  appUrl?: string
  siteName?: string
}): string {
  const name = (params.customerName || 'Customer').trim()
  const siteName = (params.siteName || 'GrabNext').trim()
  const cleanAppUrl = (params.appUrl || 'https://grabnext.pages.dev').replace(/\/+$/, '')
  const accessLink = `${cleanAppUrl}/checkout/success?orderId=${encodeURIComponent(params.orderId)}`

  const downloadLinksText =
    params.links.length === 1
      ? params.links[0].url
      : params.links.length > 1
      ? params.links
          .map((l, idx) => `${idx + 1}. ${l.assetName || l.productTitle || `File ${idx + 1}`}: ${l.url}`)
          .join('\n')
      : accessLink

  const formattedAmount = `₹${Number(params.totalAmount || 0).toLocaleString('en-IN')}`
  const setupNoteText = params.setupNotes && params.setupNotes.length > 0 ? params.setupNotes.join(' | ') : ''
  const rawTemplate = params.template && params.template.trim() ? params.template : DEFAULT_PAID_TEMPLATE
  const hasSetupTag = /{{setup_note}}/i.test(rawTemplate)

  let rendered = rawTemplate
    .replace(/{{name}}/g, name)
    .replace(/{{order_id}}/g, String(params.orderId))
    .replace(/{{products}}/g, params.productNames)
    .replace(/{{amount}}/g, formattedAmount)
    .replace(/{{download_links}}/g, downloadLinksText)
    .replace(/{{access_link}}/g, accessLink)
    .replace(/{{site_name}}/g, siteName)
    .replace(/{{setup_note}}/g, setupNoteText)

  if (setupNoteText && !hasSetupTag) {
    rendered = `${rendered.trim()}\n\nSetup Note: ${setupNoteText}`
  }

  return rendered.trim()
}

/**
 * Formats a pending/abandoned order recovery message using the Admin's saved WhatsApp Pending Template.
 */
export function buildOrderRecoveryMessage(params: {
  template?: string | null
  customerName: string
  orderId: string
  productNames: string
  originalAmount: number
  discountedAmount: number
  discountPercent: number
  recoveryLink: string
  siteName?: string
  couponCode?: string | null
}): string {
  const name = (params.customerName || 'Customer').trim()
  const siteName = (params.siteName || 'GrabNext').trim()
  const rawTemplate = params.template && params.template.trim() ? params.template : DEFAULT_PENDING_TEMPLATE

  let rendered = rawTemplate
    .replace(/{{name}}/g, name)
    .replace(/{{order_id}}/g, String(params.orderId))
    .replace(/{{products}}/g, params.productNames)
    .replace(/{{original_amount}}/g, `₹${Number(params.originalAmount || 0).toLocaleString('en-IN')}`)
    .replace(/{{amount}}/g, `₹${Number(params.discountedAmount || 0).toLocaleString('en-IN')}`)
    .replace(/{{discount}}/g, `${Number(params.discountPercent || 0)}%`)
    .replace(/{{recovery_link}}/g, params.recoveryLink)
    .replace(/{{site_name}}/g, siteName)

  if (params.couponCode && !rendered.includes(params.couponCode)) {
    rendered = `${rendered.trim()}\n\nCoupon Code: ${params.couponCode}`
  }

  return rendered.trim()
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

    // 5. Resolve download links and build message from Admin's saved WhatsApp Paid Template
    const customerName = order.userName || order.u_name || 'Customer'
    let messageText = options?.customMessage ? options.customMessage.trim() : ''

    if (!messageText) {
      const resolved = await resolveOrderDownloadLinks(order, config.appUrl)
      messageText = buildOrderDeliveryMessage({
        template: config.paidTemplate,
        customerName,
        orderId: String(order.id),
        productNames: resolved.productNames,
        totalAmount: Number(order.totalAmount || 0),
        links: resolved.links,
        setupNotes: resolved.setupNotes,
        appUrl: config.appUrl,
        siteName: config.siteName,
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
