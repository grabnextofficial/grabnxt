export const runtime = 'edge'
import { NextRequest, NextResponse } from 'next/server'
import { executeQuery } from '@/lib/db'
import { getRequestContext } from '@cloudflare/next-on-pages'
import { DEFAULT_PENDING_TEMPLATE, DEFAULT_PAID_TEMPLATE } from '@/lib/whatsapp'
import { isAdminSession } from '@/lib/admin-auth'
import { clearOpenWAConfigCache } from '@/lib/openwa'
import { clearBrevoSettingsCache } from '@/lib/brevo'

export const dynamic = 'force-dynamic'

function getEnv(key: string): string | undefined {
    try {
        const ctx = getRequestContext()
        return (ctx?.env as any)?.[key] ?? process.env[key]
    } catch {
        return process.env[key]
    }
}

// Ensure settings table exists
async function ensureTable() {
    await executeQuery(`
    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updatedAt INTEGER
    )
  `)
}

export async function GET() {
    try {
        await ensureTable()
        const isAdmin = await isAdminSession()

        // Non-admin callers (checkout / dashboard) only need public payment gateway config
        if (!isAdmin) {
            const rows = await executeQuery(
                "SELECT key, value FROM settings WHERE key IN ('payment_gateway', 'xpay_api_key', 'whatsapp_number')"
            )
            const publicSettings: Record<string, string> = {}
            if (Array.isArray(rows)) {
                for (const r of rows) publicSettings[r.key] = r.value
            }
            if (!publicSettings.payment_gateway) publicSettings.payment_gateway = 'xpay'
            if (!publicSettings.xpay_api_key) {
                publicSettings.xpay_api_key = getEnv('XPAY_API_KEY') || getEnv('NEXT_PUBLIC_XPAY_API_KEY') || 'xp_live_wtm5vj64kseuylg9cfmsl9'
            }
            if (!publicSettings.whatsapp_number) {
                publicSettings.whatsapp_number = (getEnv('WHATSAPP_NUMBER') || '917500167987').replace(/[^0-9]/g, '')
            }
            return NextResponse.json(publicSettings, {
                headers: { 'Cache-Control': 'no-store' }
            })
        }

        const rows = await executeQuery('SELECT key, value FROM settings')
        const settings: Record<string, any> = {}
        if (Array.isArray(rows)) {
            for (const r of rows) settings[r.key] = r.value
        }
        // Defaults
        if (!settings.payment_gateway) settings.payment_gateway = 'xpay'
        if (!settings.xpay_api_key) {
            settings.xpay_api_key = getEnv('XPAY_API_KEY') || getEnv('NEXT_PUBLIC_XPAY_API_KEY') || 'xp_live_wtm5vj64kseuylg9cfmsl9'
        }
        if (!settings.whatsapp_pending_template) {
            settings.whatsapp_pending_template = DEFAULT_PENDING_TEMPLATE
        }
        if (!settings.whatsapp_paid_template) {
            settings.whatsapp_paid_template = DEFAULT_PAID_TEMPLATE
        }
        if (!settings.whatsapp_recovery_discount_percent) {
            settings.whatsapp_recovery_discount_percent = '10'
        }
        // Never expose raw OPENWA_API_KEY to browser; return masked status + non-secret env fallbacks
        const effectiveOpenwaKey = String(settings.openwa_api_key || getEnv('OPENWA_API_KEY') || '').trim()
        settings.openwa_api_key_configured = Boolean(effectiveOpenwaKey)
        settings.openwa_api_key_masked = effectiveOpenwaKey
            ? (effectiveOpenwaKey.length > 8 ? `${effectiveOpenwaKey.slice(0, 4)}••••${effectiveOpenwaKey.slice(-4)}` : '••••••••')
            : ''
        delete settings.openwa_api_key
        if (!settings.openwa_base_url && getEnv('OPENWA_BASE_URL')) {
            settings.openwa_base_url = String(getEnv('OPENWA_BASE_URL')).trim().replace(/\/+$/, '')
        }
        if (!settings.openwa_session_id && getEnv('OPENWA_SESSION_ID')) {
            settings.openwa_session_id = String(getEnv('OPENWA_SESSION_ID')).trim()
        }
        if (!settings.whatsapp_delivery_enabled && getEnv('WHATSAPP_DELIVERY_ENABLED')) {
            settings.whatsapp_delivery_enabled = String(getEnv('WHATSAPP_DELIVERY_ENABLED')).trim().toLowerCase()
        }
        if (!settings.whatsapp_number) {
            settings.whatsapp_number = (getEnv('WHATSAPP_NUMBER') || '917500167987').replace(/[^0-9]/g, '')
        }
        return NextResponse.json(settings, {
            headers: { 'Cache-Control': 'private, no-store' }
        })
    } catch (error: any) {
        return NextResponse.json({ error: error.message }, { status: 500 })
    }
}

export async function POST(request: NextRequest) {
    try {
        const isAdmin = await isAdminSession()
        if (!isAdmin) {
            return NextResponse.json({ error: 'Unauthorized: Admin access required' }, { status: 403 })
        }

        await ensureTable()
        const data = await request.json()
        const now = Date.now()
        for (const [key, value] of Object.entries(data)) {
            if (key === 'openwa_base_url') {
                const cleanUrl = String(value || '').trim().replace(/\/+$/, '')
                await executeQuery(
                    'INSERT INTO settings (key, value, updatedAt) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updatedAt = excluded.updatedAt',
                    [key, cleanUrl, now]
                )
                continue
            }
            if (key === 'openwa_api_key' && !String(value || '').trim()) {
                // Skip overwriting stored API key if blank input submitted
                continue
            }
            await executeQuery(
                'INSERT INTO settings (key, value, updatedAt) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updatedAt = excluded.updatedAt',
                [key, String(value), now]
            )
        }
        clearOpenWAConfigCache()
        clearBrevoSettingsCache()
        return NextResponse.json({ success: true })
    } catch (error: any) {
        return NextResponse.json({ error: error.message }, { status: 500 })
    }
}
