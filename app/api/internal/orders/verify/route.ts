export const runtime = 'edge'
import { NextRequest, NextResponse } from 'next/server'
import { getRequestContext } from '@cloudflare/next-on-pages'
import { executeQuery } from '@/lib/db'
import { getOpenWAConfig, normalizeWhatsAppPhone } from '@/lib/openwa'
import { resolveOrderDownloadLinks } from '@/lib/whatsapp-delivery'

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

/**
 * GET /api/internal/orders/verify?orderId=ORD-...&phone=...
 * Protected endpoint for WhatsApp AI support bot / OpenWA plugin order lookup.
 */
export async function GET(request: NextRequest) {
  try {
    const secret = (getEnv('INTERNAL_API_SECRET') || '').trim()
    if (!secret) {
      return NextResponse.json(
        { error: 'INTERNAL_API_SECRET is not configured on the server' },
        { status: 503 }
      )
    }

    const authHeader = request.headers.get('authorization') || ''
    const bearer = authHeader.toLowerCase().startsWith('bearer ') ? authHeader.slice(7).trim() : ''
    const headerSecret = (request.headers.get('x-internal-secret') || '').trim()
    const provided = bearer || headerSecret

    if (!provided || !constantTimeEqual(provided, secret)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const url = new URL(request.url)
    const orderId = (url.searchParams.get('orderId') || '').trim()
    const phoneParam = (url.searchParams.get('phone') || '').trim()

    if (!orderId) {
      return NextResponse.json({ error: 'orderId query parameter is required' }, { status: 400 })
    }

    const rows = (await executeQuery(
      `SELECT o.*, u.displayName AS u_name, u.phone AS u_phone
       FROM orders o
       LEFT JOIN users u ON o.userId = u.uid
       WHERE o.id = ? LIMIT 1`,
      [orderId]
    )) as any[]

    if (!Array.isArray(rows) || rows.length === 0) {
      return NextResponse.json({ verified: false, found: false, orderId, error: 'Order not found' }, { status: 404 })
    }

    const order = rows[0]
    const orderPhoneRaw = order.userPhone || order.u_phone || ''
    const normOrderPhone = normalizeWhatsAppPhone(orderPhoneRaw)
    const normQueryPhone = phoneParam ? normalizeWhatsAppPhone(phoneParam) : null

    if (phoneParam) {
      if (!normQueryPhone || !normOrderPhone || normQueryPhone.digits !== normOrderPhone.digits) {
        return NextResponse.json({
          verified: false,
          found: true,
          phoneMatched: false,
          orderId: order.id,
          error: 'Phone number does not match order record',
        })
      }
    }

    const isPaid = order.status === 'paid' || order.status === 'completed'
    const config = await getOpenWAConfig()

    const resolved = await resolveOrderDownloadLinks(order, config.appUrl)

    return NextResponse.json(
      {
        verified: true,
        found: true,
        phoneMatched: phoneParam ? true : null,
        orderId: order.id,
        status: order.status,
        isPaid,
        customerName: order.userName || order.u_name || 'Customer',
        phone: normOrderPhone?.digits || null,
        totalAmount: Number(order.totalAmount || 0),
        paymentId: order.paymentId || null,
        productNames: resolved.productNames,
        downloadLinks: isPaid ? resolved.links : [],
        whatsappStatus: order.whatsappStatus || 'pending',
        whatsappSentAt: order.whatsappSentAt || null,
        createdAt: order.createdAt || null,
      },
      { headers: { 'Cache-Control': 'private, no-store' } }
    )
  } catch (error: any) {
    console.error('[Internal Order Verify API Error]:', error)
    return NextResponse.json({ error: error.message || 'Internal server error' }, { status: 500 })
  }
}
