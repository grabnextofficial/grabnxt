export const runtime = 'edge'
import { NextResponse } from 'next/server'
import { isAdminSession } from '@/lib/admin-auth'
import { getOpenWAHealth } from '@/lib/openwa'

export const dynamic = 'force-dynamic'

// GET /api/admin/whatsapp/status
export async function GET() {
  try {
    const admin = await isAdminSession()
    if (!admin) {
      return NextResponse.json({ error: 'Unauthorized: Admin access required' }, { status: 403 })
    }

    const health = await getOpenWAHealth(true)
    return NextResponse.json(health, { headers: { 'Cache-Control': 'no-store' } })
  } catch (error: any) {
    console.error('[Admin WhatsApp Status Error]:', error)
    return NextResponse.json({ error: error.message || 'Failed to check OpenWA status' }, { status: 500 })
  }
}
