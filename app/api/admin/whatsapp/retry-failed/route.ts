export const runtime = 'edge'
import { NextRequest, NextResponse } from 'next/server'
import { executeQuery } from '@/lib/db'
import { isAdminSession } from '@/lib/admin-auth'
import { deliverOrderOnWhatsApp } from '@/lib/whatsapp-delivery'

export const dynamic = 'force-dynamic'

// POST /api/admin/whatsapp/retry-failed
export async function POST(request: NextRequest) {
  try {
    const admin = await isAdminSession()
    if (!admin) {
      return NextResponse.json({ error: 'Unauthorized: Admin access required' }, { status: 403 })
    }

    const body = await request.json().catch(() => ({}))
    const limit = Math.min(20, Math.max(1, Number(body?.limit || 15)))

    let failedOrders: any[] = []
    try {
      failedOrders = (await executeQuery(
        `SELECT id FROM orders
         WHERE status IN ('paid', 'completed')
           AND whatsappStatus = 'failed'
         ORDER BY updatedAt DESC
         LIMIT ?`,
        [limit]
      )) as any[]
    } catch (err: any) {
      return NextResponse.json(
        { error: 'WhatsApp columns not migrated yet. Please run /api/init first.', details: err?.message },
        { status: 400 }
      )
    }

    if (!Array.isArray(failedOrders) || failedOrders.length === 0) {
      return NextResponse.json({
        success: true,
        total: 0,
        sent: 0,
        failed: 0,
        results: [],
        message: 'No failed paid orders found to retry.',
      })
    }

    let sent = 0
    let failed = 0
    const results: Array<{ orderId: string; ok: boolean; error?: string | null }> = []

    for (let i = 0; i < failedOrders.length; i++) {
      const orderId = String(failedOrders[i].id)
      const res = await deliverOrderOnWhatsApp(orderId, { forceResend: true })
      if (res.ok) {
        sent++
      } else {
        failed++
      }
      results.push({ orderId, ok: res.ok, error: res.error || null })

      if (i < failedOrders.length - 1) {
        await new Promise((resolve) => setTimeout(resolve, 1000))
      }
    }

    return NextResponse.json({
      success: true,
      total: failedOrders.length,
      sent,
      failed,
      results,
    })
  } catch (error: any) {
    console.error('[Admin Retry Failed WA Error]:', error)
    return NextResponse.json({ error: error.message || 'Internal server error' }, { status: 500 })
  }
}
