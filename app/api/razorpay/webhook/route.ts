export const runtime = 'edge'
import { NextRequest, NextResponse } from 'next/server'
import { getRequestContext } from '@cloudflare/next-on-pages'
import { executeQuery } from '@/lib/db'
import { sendOrderSuccessEmail } from '@/lib/brevo'
import { triggerWhatsAppDeliveryAsync } from '@/lib/whatsapp-delivery'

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

async function verifyRazorpayWebhookSignature(
  rawBody: string,
  signatureHex: string,
  secret: string
): Promise<boolean> {
  if (!rawBody || !signatureHex || !secret) return false
  const enc = new TextEncoder()
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  )
  const sigBuf = await crypto.subtle.sign('HMAC', key, enc.encode(rawBody))
  const computedHex = Array.from(new Uint8Array(sigBuf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
  return constantTimeEqual(computedHex.toLowerCase(), signatureHex.trim().toLowerCase())
}

/**
 * POST /api/razorpay/webhook
 * Receives signed server-to-server payment notifications from Razorpay.
 */
export async function POST(request: NextRequest) {
  try {
    const rawBody = await request.text()
    const signature = request.headers.get('x-razorpay-signature') || ''

    const rows = (await executeQuery(
      "SELECT value FROM settings WHERE key = 'razorpay_webhook_secret' LIMIT 1"
    ).catch(() => [])) as any[]
    const secret =
      (rows?.[0]?.value ? String(rows[0].value).trim() : '') ||
      getEnv('RAZORPAY_WEBHOOK_SECRET') ||
      ''

    if (!secret) {
      return NextResponse.json({ error: 'Razorpay webhook secret not configured' }, { status: 500 })
    }

    const valid = await verifyRazorpayWebhookSignature(rawBody, signature, secret)
    if (!valid) {
      return NextResponse.json({ error: 'Invalid webhook signature' }, { status: 401 })
    }

    const payload = JSON.parse(rawBody)
    const event = String(payload?.event || '')
    if (event !== 'payment.captured' && event !== 'order.paid') {
      return NextResponse.json({ received: true, ignored: true })
    }

    const paymentEntity = payload?.payload?.payment?.entity
    const orderEntity = payload?.payload?.order?.entity
    const razorpayPaymentId = String(paymentEntity?.id || '').trim()
    const orderId = String(
      paymentEntity?.notes?.orderId ||
        orderEntity?.receipt ||
        orderEntity?.notes?.orderId ||
        ''
    ).trim()

    if (!orderId || !razorpayPaymentId) {
      return NextResponse.json({ received: true, ignored: true, reason: 'Missing orderId or paymentId' })
    }

    const orders = (await executeQuery(
      'SELECT id, totalAmount, status FROM orders WHERE id = ? LIMIT 1',
      [orderId]
    )) as any[]

    if (!orders || orders.length === 0) {
      return NextResponse.json({ error: 'Order not found' }, { status: 404 })
    }

    const dbOrder = orders[0]
    if (dbOrder.status === 'paid' || dbOrder.status === 'completed') {
      // Idempotently ensure WhatsApp delivery wasn't missed
      triggerWhatsAppDeliveryAsync(orderId)
      return NextResponse.json({ received: true, orderId, alreadyPaid: true })
    }

    const expectedPaise = Math.round(Number(dbOrder.totalAmount) * 100)
    const paidPaise = Number(paymentEntity?.amount || 0)
    if (paidPaise + 100 < expectedPaise) {
      return NextResponse.json({ error: 'Amount mismatch' }, { status: 400 })
    }

    const now = Date.now()
    await executeQuery(
      'UPDATE orders SET status = ?, paymentId = ?, updatedAt = ? WHERE id = ?',
      ['paid', razorpayPaymentId, now, orderId]
    )

    try {
      await sendOrderSuccessEmail(orderId)
    } catch (e: any) {
      console.error(`[Razorpay Webhook] Email error for ${orderId}:`, e?.message)
    }

    triggerWhatsAppDeliveryAsync(orderId)

    return NextResponse.json({
      received: true,
      orderId,
      paymentId: razorpayPaymentId,
      status: 'paid',
    })
  } catch (error: any) {
    console.error('[Razorpay Webhook Exception]:', error)
    return NextResponse.json({ error: error.message || 'Webhook error' }, { status: 500 })
  }
}
