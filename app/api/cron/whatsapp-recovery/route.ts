export const runtime = 'edge'
import { NextRequest, NextResponse } from 'next/server'
import { getRequestContext } from '@cloudflare/next-on-pages'
import { executeQuery } from '@/lib/db'
import { isAdminSession } from '@/lib/admin-auth'
import { getOpenWAConfig, normalizeWhatsAppPhone, sendWhatsAppText } from '@/lib/openwa'
import { buildOrderRecoveryMessage } from '@/lib/whatsapp-delivery'
import { createOrderRecoveryToken } from '@/lib/session'
import { createOrGetShortLink } from '@/lib/short-link'

export const dynamic = 'force-dynamic'

function getEnv(key: string): string | undefined {
  try {
    const ctx = getRequestContext()
    return (ctx?.env as any)?.[key] ?? process.env[key]
  } catch {
    return process.env[key]
  }
}

function constantTimeEqual(a: string, b: string): boolean {
  const enc = new TextEncoder()
  const bufA = enc.encode(a)
  const bufB = enc.encode(b)
  const len = Math.max(bufA.length, bufB.length)
  let diff = bufA.length ^ bufB.length
  for (let i = 0; i < len; i++) {
    diff |= (bufA[i] || 0) ^ (bufB[i] || 0)
  }
  return diff === 0
}

async function isAuthorizedCron(request: NextRequest): Promise<boolean> {
  const cronSecret = (getEnv('CRON_SECRET') || '').trim()
  const authHeader = request.headers.get('authorization') || ''
  const bearer = authHeader.toLowerCase().startsWith('bearer ') ? authHeader.slice(7).trim() : ''
  const headerSecret = (request.headers.get('x-cron-secret') || '').trim()
  const provided = bearer || headerSecret

  if (cronSecret && provided && constantTimeEqual(provided, cronSecret)) {
    return true
  }

  return await isAdminSession()
}

function parseItems(raw: any): any[] {
  if (Array.isArray(raw)) return raw
  if (typeof raw === 'string' && raw.trim()) {
    try {
      const parsed = JSON.parse(raw)
      return Array.isArray(parsed) ? parsed : []
    } catch {
      return []
    }
  }
  return []
}

async function handleRecoveryRun(request: NextRequest) {
  try {
    const authorized = await isAuthorizedCron(request)
    if (!authorized) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const url = new URL(request.url)
    const dryRun = url.searchParams.get('dryRun') === '1'

    const config = await getOpenWAConfig(true)
    if (!config.enabled) {
      return NextResponse.json({
        success: false,
        skipped: true,
        reason: 'WhatsApp delivery is disabled (WHATSAPP_DELIVERY_ENABLED !== true)',
      })
    }

    if (!config.baseUrl || !config.apiKey || !config.sessionId) {
      return NextResponse.json({
        success: false,
        skipped: true,
        reason: 'OpenWA server URL, API key, or session ID not configured',
      })
    }

    const now = Date.now()
    const fifteenMinutesAgo = now - 15 * 60 * 1000
    const twentyFourHoursAgo = now - 24 * 60 * 60 * 1000
    const dailyCap = Math.max(1, Number(getEnv('WHATSAPP_RECOVERY_DAILY_CAP') || 25))
    const batchLimit = Math.min(10, Math.max(1, Number(url.searchParams.get('limit') || 10)))

    // 1. Check daily cap in 1 indexed query
    let sentLast24h = 0
    try {
      const capRows = (await executeQuery(
        'SELECT COUNT(*) AS cnt FROM orders WHERE whatsappReminderSentAt >= ?',
        [twentyFourHoursAgo]
      )) as any[]
      sentLast24h = Number(capRows?.[0]?.cnt || 0)
    } catch (err: any) {
      return NextResponse.json(
        { error: 'Orders WhatsApp reminder column not migrated yet. Run /api/init first.', details: err?.message },
        { status: 400 }
      )
    }

    const remainingDaily = Math.max(0, dailyCap - sentLast24h)
    if (remainingDaily <= 0) {
      return NextResponse.json({
        success: true,
        sent: 0,
        skipped: 0,
        reason: `Daily recovery reminder cap (${dailyCap}) reached in last 24h`,
      })
    }

    const fetchLimit = Math.min(batchLimit, remainingDaily) * 2

    // 2. Fetch pending/failed unpaid orders between 15m and 24h old with no reminder sent yet
    const candidates = (await executeQuery(
      `SELECT o.id, o.userId, o.userName, o.userEmail, o.userPhone, o.items, o.totalAmount, o.createdAt,
              u.displayName AS u_name, u.email AS u_email, u.phone AS u_phone
       FROM orders o
       LEFT JOIN users u ON o.userId = u.uid
       WHERE o.status IN ('pending', 'failed')
         AND o.whatsappReminderSentAt IS NULL
         AND o.createdAt <= ?
         AND o.createdAt >= ?
       ORDER BY o.createdAt ASC
       LIMIT ?`,
      [fifteenMinutesAgo, twentyFourHoursAgo, fetchLimit]
    )) as any[]

    if (!Array.isArray(candidates) || candidates.length === 0) {
      return NextResponse.json({
        success: true,
        sent: 0,
        skipped: 0,
        message: 'No eligible abandoned orders found.',
      })
    }

    // 3. Batch check recent paid orders (last 7 days) so we don't remind customers who already paid for the same product
    const sevenDaysAgo = now - 7 * 24 * 60 * 60 * 1000
    const recentPaidRows = (await executeQuery(
      `SELECT o.userEmail, o.userPhone, o.items, u.email AS u_email, u.phone AS u_phone
       FROM orders o
       LEFT JOIN users u ON o.userId = u.uid
       WHERE o.status IN ('paid', 'completed')
         AND o.createdAt >= ?`,
      [sevenDaysAgo]
    ).catch(() => [])) as any[]

    const paidPhoneProductSet = new Set<string>()
    const paidEmailProductSet = new Set<string>()

    for (const row of recentPaidRows || []) {
      const normPhone = normalizeWhatsAppPhone(row.userPhone || row.u_phone)?.digits || ''
      const normEmail = String(row.userEmail || row.u_email || '').trim().toLowerCase()
      const paidItems = parseItems(row.items)
      for (const it of paidItems) {
        const pid = String(it.productId || it.id || '').trim()
        if (!pid) continue
        if (normPhone) paidPhoneProductSet.add(`${normPhone}:${pid}`)
        if (normEmail) paidEmailProductSet.add(`${normEmail}:${pid}`)
      }
    }

    // 4. Batch load product coupon info for candidate items
    const allProductIds = Array.from(
      new Set(
        candidates.flatMap((c) =>
          parseItems(c.items).map((it) => String(it.productId || it.id || '').trim()).filter(Boolean)
        )
      )
    )
    const productCouponMap: Record<string, { coupon?: string | null; percent?: number | null }> = {}
    if (allProductIds.length > 0) {
      const placeholders = allProductIds.map(() => '?').join(',')
      const prodRows = (await executeQuery(
        `SELECT id, enableDiscountPopup, discountPopupCoupon, discountPopupPercent FROM products WHERE id IN (${placeholders})`,
        allProductIds
      ).catch(() => [])) as any[]
      for (const p of prodRows || []) {
        if (p.enableDiscountPopup && p.discountPopupCoupon) {
          productCouponMap[p.id] = {
            coupon: String(p.discountPopupCoupon).trim(),
            percent: Number(p.discountPopupPercent || 0),
          }
        }
      }
    }

    const defaultDiscountPercent = config.recoveryDiscountPercent

    let sent = 0
    let skipped = 0
    const details: Array<{ orderId: string; status: string; reason?: string }> = []
    const maxToSend = Math.min(batchLimit, remainingDaily)

    for (const order of candidates) {
      if (sent >= maxToSend) break

      const rawPhone = order.userPhone || order.u_phone || ''
      const normPhone = normalizeWhatsAppPhone(rawPhone)
      if (!normPhone) {
        skipped++
        details.push({ orderId: order.id, status: 'skipped', reason: 'invalid_or_missing_phone' })
        continue
      }

      const normEmail = String(order.userEmail || order.u_email || '').trim().toLowerCase()
      const orderItems = parseItems(order.items)
      const itemProductIds = orderItems.map((it) => String(it.productId || it.id || '').trim()).filter(Boolean)

      const alreadyPaidSameProduct = itemProductIds.some(
        (pid) =>
          paidPhoneProductSet.has(`${normPhone.digits}:${pid}`) ||
          (normEmail && paidEmailProductSet.has(`${normEmail}:${pid}`))
      )

      if (alreadyPaidSameProduct) {
        skipped++
        // Mark reminder timestamp so we don't re-evaluate this duplicate pending order repeatedly
        if (!dryRun) {
          await executeQuery(
            'UPDATE orders SET whatsappReminderSentAt = ?, updatedAt = ? WHERE id = ? AND whatsappReminderSentAt IS NULL',
            [now, now, order.id]
          ).catch(() => {})
        }
        details.push({ orderId: order.id, status: 'skipped', reason: 'already_paid_same_product' })
        continue
      }

      if (dryRun) {
        sent++
        details.push({ orderId: order.id, status: 'would_send' })
        continue
      }

      // Atomically claim reminder slot before sending so concurrent runs never double-message
      const claimRes: any = await executeQuery(
        'UPDATE orders SET whatsappReminderSentAt = ?, updatedAt = ? WHERE id = ? AND whatsappReminderSentAt IS NULL',
        [Date.now(), Date.now(), order.id]
      )
      const changes = claimRes?.meta?.changes ?? claimRes?.changes
      if (typeof changes === 'number' && changes === 0) {
        skipped++
        details.push({ orderId: order.id, status: 'skipped', reason: 'already_claimed' })
        continue
      }

      const firstPid = itemProductIds[0]
      const prodCoupon = firstPid ? productCouponMap[firstPid] : undefined

      const recoveryToken = await createOrderRecoveryToken({
        orderId: String(order.id),
        email: normEmail,
        discountPercent: defaultDiscountPercent,
      })

      const fullRecoveryUrl = `${config.appUrl}/checkout?orderId=${encodeURIComponent(String(order.id))}&token=${encodeURIComponent(recoveryToken)}&recover=1`
      const shortCode = await createOrGetShortLink({
        targetUrl: fullRecoveryUrl,
        orderId: String(order.id),
        ttlDays: 14,
      })
      const checkoutUrl = `${config.appUrl}/r/${shortCode}`

      const productNames =
        orderItems.map((it: any) => it.title || it.name).filter(Boolean).join(', ') || 'Digital Product'
      const customerName = order.userName || order.u_name || 'Customer'
      const originalTotal = Number(order.totalAmount || 0)
      const discountAmount =
        defaultDiscountPercent > 0 ? Math.max(1, Math.round(originalTotal * (defaultDiscountPercent / 100))) : 0
      const discountedTotal = Math.max(1, originalTotal - discountAmount)

      const message = buildOrderRecoveryMessage({
        template: config.pendingTemplate,
        customerName,
        orderId: String(order.id),
        productNames,
        originalAmount: originalTotal,
        discountedAmount: discountedTotal,
        discountPercent: defaultDiscountPercent,
        recoveryLink: checkoutUrl,
        siteName: config.siteName,
        couponCode: prodCoupon?.coupon || null,
      })

      const sendRes = await sendWhatsAppText({
        phone: normPhone.digits,
        text: message,
        timeoutMs: 15000,
      })

      if (sendRes.ok) {
        sent++
        details.push({ orderId: order.id, status: 'sent' })
      } else {
        skipped++
        details.push({ orderId: order.id, status: 'failed', reason: sendRes.error || 'send_failed' })
      }

      if (sent < maxToSend) {
        await new Promise((resolve) => setTimeout(resolve, 2500))
      }
    }

    return NextResponse.json({
      success: true,
      dryRun,
      sent,
      skipped,
      dailyCap,
      sentLast24h: sentLast24h + (dryRun ? 0 : sent),
      details,
    })
  } catch (error: any) {
    console.error('[WhatsApp Recovery Cron Error]:', error)
    return NextResponse.json({ error: error.message || 'Internal server error' }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  return handleRecoveryRun(request)
}

export async function GET(request: NextRequest) {
  return handleRecoveryRun(request)
}
