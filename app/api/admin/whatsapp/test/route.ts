export const runtime = 'edge'
import { NextRequest, NextResponse } from 'next/server'
import { isAdminSession } from '@/lib/admin-auth'
import { normalizeWhatsAppPhone, sendWhatsAppText } from '@/lib/openwa'
import { sanitizePlainWhatsAppText } from '@/lib/whatsapp-delivery'

export const dynamic = 'force-dynamic'

// POST /api/admin/whatsapp/test
export async function POST(request: NextRequest) {
  try {
    const admin = await isAdminSession()
    if (!admin) {
      return NextResponse.json({ error: 'Unauthorized: Admin access required' }, { status: 403 })
    }

    const body = await request.json().catch(() => ({}))
    const rawPhone = String(body?.phone || '').trim()
    const rawText = String(body?.message || '').trim()

    const normalized = normalizeWhatsAppPhone(rawPhone)
    if (!normalized) {
      return NextResponse.json(
        { error: 'Valid phone number is required (10-digit Indian mobile or 11-15 digits with country code).' },
        { status: 400 }
      )
    }

    const text = sanitizePlainWhatsAppText(
      rawText ||
        `Namaste! Yeh GrabNext OpenWA WhatsApp delivery test message hai.\nServer connection sahi kaam kar raha hai.\nTimestamp: ${new Date().toISOString()}`
    )

    const result = await sendWhatsAppText({
      phone: normalized.digits,
      text,
      timeoutMs: 15000,
      bypassEnabledCheck: true,
    })

    if (!result.ok) {
      return NextResponse.json(
        { success: false, error: result.error || 'Failed to send test WhatsApp message' },
        { status: 500 }
      )
    }

    return NextResponse.json({
      success: true,
      phone: result.digits,
      chatId: result.chatId,
      messageId: result.messageId,
    })
  } catch (error: any) {
    console.error('[Admin WhatsApp Test Error]:', error)
    return NextResponse.json({ error: error.message || 'Internal server error' }, { status: 500 })
  }
}
