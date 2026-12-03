export const runtime = 'edge'
import { NextRequest, NextResponse } from 'next/server'
import { executeQuery } from '@/lib/db'
import { createOrderRecoveryToken } from '@/lib/session'
import { formatWhatsAppPhone, DEFAULT_PENDING_TEMPLATE, DEFAULT_PAID_TEMPLATE } from '@/lib/whatsapp'
import { createOrGetShortLink } from '@/lib/short-link'
import { isAdminSession } from '@/lib/admin-auth'
import { deliverOrderOnWhatsApp, resolveOrderDownloadLinks, buildOrderDeliveryMessage, buildOrderRecoveryMessage } from '@/lib/whatsapp-delivery'
import { getOpenWAConfig, normalizeWhatsAppPhone, sendWhatsAppText } from '@/lib/openwa'

export const dynamic = 'force-dynamic'

// GET /api/orders/[id]/whatsapp?type=pending|paid&discount=15
export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const isAdmin = await isAdminSession()
    if (!isAdmin) {
      return NextResponse.json({ error: 'Unauthorized: Admin access required' }, { status: 403 })
    }

    const { id } = params
    if (!id) {
      return NextResponse.json({ error: 'Order ID is required' }, { status: 400 })
    }

    const url = new URL(request.url)
    const typeParam = url.searchParams.get('type') // 'pending' | 'paid'
    const discountParam = url.searchParams.get('discount') // custom discount override

    // Fetch order from DB
    const orderRows = (await executeQuery(
      `SELECT 
        o.*,
        u.displayName AS u_name,
        u.email AS u_email,
        u.phone AS u_phone
      FROM orders o
      LEFT JOIN users u ON o.userId = u.uid
      WHERE o.id = ? LIMIT 1`,
      [id]
    )) as any[]

    if (!orderRows || orderRows.length === 0) {
      return NextResponse.json({ error: 'Order not found' }, { status: 404 })
    }

    const order = orderRows[0]
    const isPaid = order.status === 'paid' || order.status === 'completed'
    const messageType = typeParam ? typeParam : (isPaid ? 'paid' : 'pending')

    // Fetch site settings
    const settingsRows = (await executeQuery(
      `SELECT key, value FROM settings WHERE key IN (
        'whatsapp_pending_template',
        'whatsapp_paid_template',
        'whatsapp_recovery_discount_percent',
        'app_url',
        'sender_name',
        'whatsapp_number'
      )`
    ).catch(() => [])) as any[]

    const settingsMap: Record<string, string> = {}
    if (Array.isArray(settingsRows)) {
      settingsRows.forEach((r) => {
        settingsMap[r.key] = r.value
      })
    }

    const appUrl = (settingsMap['app_url'] || process.env.NEXT_PUBLIC_APP_URL || 'https://grabnext.pages.dev').replace(/\/+$/, '')
    const siteName = settingsMap['sender_name'] || 'GrabNext'

    const customerName = order.userName || order.u_name || 'Customer'
    const rawPhone = order.userPhone || order.u_phone || ''
    const cleanPhone = formatWhatsAppPhone(rawPhone)

    let items: any[] = []
    try {
      items = Array.isArray(order.items) ? order.items : JSON.parse(order.items || '[]')
    } catch {
      items = []
    }

    const productNames = items.map((it: any) => it.title || it.name).filter(Boolean).join(', ') || 'Digital Products'
    const originalTotal = Number(order.totalAmount || 0)

    let message = ''
    let recoveryLink = ''
    let fullRecoveryUrl = ''
    let downloadLinks = ''
    let activeDiscountPercent = 10
    let discountedTotal = originalTotal

    let openwaMessage = ''
    if (messageType === 'pending') {
      const settingDiscount = Number(settingsMap['whatsapp_recovery_discount_percent'] || 10)
      activeDiscountPercent = discountParam !== null && discountParam !== undefined && !isNaN(Number(discountParam))
        ? Math.max(0, Math.min(100, Number(discountParam)))
        : settingDiscount

      const discountAmount = activeDiscountPercent > 0
        ? Math.max(1, Math.round(originalTotal * (activeDiscountPercent / 100)))
        : 0
      discountedTotal = Math.max(1, originalTotal - discountAmount)

      const recoveryToken = await createOrderRecoveryToken({
        orderId: order.id,
        email: order.userEmail || order.u_email || '',
        discountPercent: activeDiscountPercent,
      })

      fullRecoveryUrl = `${appUrl}/checkout?orderId=${encodeURIComponent(order.id)}&token=${encodeURIComponent(recoveryToken)}&recover=1`

      // Generate ultra short link for WhatsApp
      const shortCode = await createOrGetShortLink({
        targetUrl: fullRecoveryUrl,
        orderId: String(order.id),
        ttlDays: 14,
      })

      recoveryLink = `${appUrl}/r/${shortCode}`

      const template = settingsMap['whatsapp_pending_template'] || DEFAULT_PENDING_TEMPLATE

      message = buildOrderRecoveryMessage({
        template,
        customerName,
        orderId: String(order.id),
        productNames,
        originalAmount: originalTotal,
        discountedAmount: discountedTotal,
        discountPercent: activeDiscountPercent,
        recoveryLink,
        siteName,
      })
    } else {
      // Paid order: generate direct download links using Admin's saved template
      const successUrl = `${appUrl}/checkout/success?orderId=${encodeURIComponent(order.id)}`
      const resolved = await resolveOrderDownloadLinks(order, appUrl)
      const template = settingsMap['whatsapp_paid_template'] || DEFAULT_PAID_TEMPLATE

      downloadLinks =
        resolved.links.length === 1
          ? resolved.links[0].url
          : resolved.links.length > 1
          ? resolved.links.map((l, idx) => `${idx + 1}. ${l.assetName || l.productTitle}: ${l.url}`).join('\n')
          : successUrl

      message = buildOrderDeliveryMessage({
        template,
        customerName,
        orderId: String(order.id),
        productNames: resolved.productNames,
        totalAmount: originalTotal,
        links: resolved.links,
        setupNotes: resolved.setupNotes,
        appUrl,
        siteName,
      })
      openwaMessage = message
    }

    const whatsappUrl = cleanPhone
      ? `https://wa.me/${cleanPhone}?text=${encodeURIComponent(message)}`
      : `https://wa.me/?text=${encodeURIComponent(message)}`

    return NextResponse.json({
      success: true,
      orderId: order.id,
      type: messageType,
      phone: cleanPhone,
      rawPhone,
      customerName,
      message,
      openwaMessage: openwaMessage || message,
      whatsappUrl,
      recoveryLink,
      fullRecoveryUrl,
      discountPercent: activeDiscountPercent,
      originalTotal,
      discountedTotal,
      downloadLinks,
    })
  } catch (error: any) {
    console.error('[WhatsApp Order API Error]:', error)
    return NextResponse.json({ error: error.message || 'Internal server error' }, { status: 500 })
  }
}

// POST /api/orders/[id]/whatsapp - Admin manually sends or resends order delivery via OpenWA
export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const isAdmin = await isAdminSession()
    if (!isAdmin) {
      return NextResponse.json({ error: 'Unauthorized: Admin access required' }, { status: 403 })
    }

    const { id } = params
    if (!id) {
      return NextResponse.json({ error: 'Order ID is required' }, { status: 400 })
    }

    const body = await request.json().catch(() => ({}))
    const rawPhone = typeof body?.phone === 'string' ? body.phone.trim() : ''
    const customMessage = typeof body?.message === 'string' ? body.message.trim() : ''
    const reqType = body?.type === 'pending' ? 'pending' : 'paid'

    if (rawPhone && !normalizeWhatsAppPhone(rawPhone)) {
      return NextResponse.json(
        { error: 'Invalid phone number. Enter a 10-digit Indian mobile or 11-15 digit number with country code.' },
        { status: 400 }
      )
    }

    if (reqType === 'pending') {
      const orderRows = (await executeQuery(
        `SELECT o.*, u.displayName AS u_name, u.email AS u_email, u.phone AS u_phone
         FROM orders o LEFT JOIN users u ON o.userId = u.uid
         WHERE o.id = ? LIMIT 1`,
        [id]
      )) as any[]

      if (!orderRows || orderRows.length === 0) {
        return NextResponse.json({ error: 'Order not found' }, { status: 404 })
      }

      const order = orderRows[0]
      const targetPhone = rawPhone || order.userPhone || order.u_phone || ''
      const normalized = normalizeWhatsAppPhone(targetPhone)
      if (!normalized) {
        return NextResponse.json({ error: 'Customer phone number is missing or invalid' }, { status: 400 })
      }

      const config = await getOpenWAConfig(true)
      let textToSend = customMessage
      if (!textToSend) {
        let items: any[] = []
        try { items = Array.isArray(order.items) ? order.items : JSON.parse(order.items || '[]') } catch {}
        const productNames = items.map((it: any) => it.title || it.name).filter(Boolean).join(', ') || 'Digital Products'
        const originalTotal = Number(order.totalAmount || 0)
        const requestedDiscount = body?.discountPercent
        const discountPercent =
          requestedDiscount !== undefined && requestedDiscount !== null && !isNaN(Number(requestedDiscount))
            ? Math.max(0, Math.min(90, Number(requestedDiscount)))
            : config.recoveryDiscountPercent
        const discountAmount = discountPercent > 0 ? Math.max(1, Math.round(originalTotal * (discountPercent / 100))) : 0
        const discountedTotal = Math.max(1, originalTotal - discountAmount)

        const recoveryToken = await createOrderRecoveryToken({
          orderId: order.id,
          email: order.userEmail || order.u_email || '',
          discountPercent,
        })
        const fullRecoveryUrl = `${config.appUrl}/checkout?orderId=${encodeURIComponent(order.id)}&token=${encodeURIComponent(recoveryToken)}&recover=1`
        const shortCode = await createOrGetShortLink({
          targetUrl: fullRecoveryUrl,
          orderId: String(order.id),
          ttlDays: 14,
        })

        textToSend = buildOrderRecoveryMessage({
          template: config.pendingTemplate,
          customerName: order.userName || order.u_name || 'Customer',
          orderId: String(order.id),
          productNames,
          originalAmount: originalTotal,
          discountedAmount: discountedTotal,
          discountPercent,
          recoveryLink: `${config.appUrl}/r/${shortCode}`,
          siteName: config.siteName,
        })
      }

      const sendRes = await sendWhatsAppText({
        phone: normalized.digits,
        text: textToSend,
        timeoutMs: 15000,
        bypassEnabledCheck: true,
      })

      if (!sendRes.ok) {
        return NextResponse.json({ success: false, error: sendRes.error || 'Failed to send via OpenWA' }, { status: 500 })
      }

      const now = Date.now()
      await executeQuery(
        'UPDATE orders SET whatsappReminderSentAt = ?, userPhone = COALESCE(?, userPhone), updatedAt = ? WHERE id = ?',
        [now, rawPhone || null, now, id]
      ).catch(() => {})

      return NextResponse.json({
        success: true,
        orderId: id,
        phone: sendRes.digits,
        messageId: sendRes.messageId,
        whatsappStatus: 'sent',
        whatsappSentAt: now,
      })
    }

    const result = await deliverOrderOnWhatsApp(id, {
      forceResend: true,
      overridePhone: rawPhone || undefined,
      customMessage: customMessage || undefined,
    })

    if (!result.ok) {
      return NextResponse.json(
        { success: false, error: result.error || 'Failed to send WhatsApp message', result },
        { status: 500 }
      )
    }

    return NextResponse.json({
      success: true,
      orderId: id,
      phone: result.phone,
      messageId: result.messageId,
      whatsappStatus: result.status,
      whatsappSentAt: Date.now(),
    })
  } catch (error: any) {
    console.error('[WhatsApp Manual Resend API Error]:', error)
    return NextResponse.json({ error: error.message || 'Internal server error' }, { status: 500 })
  }
}
