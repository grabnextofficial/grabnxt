export const runtime = 'edge'
import { NextRequest, NextResponse } from 'next/server'
import { executeQuery } from '@/lib/db'
import { isAdminSession } from '@/lib/admin-auth'
import { CACHE_KEYS, getCachedJson, invalidateEdgeCache } from '@/lib/edge-cache'

export const dynamic = 'force-dynamic'

interface AdminStatsPayload {
  orders: number
  revenue: number
  pendingOrders: number
  completedOrders: number
  users: number
  adminUsers: number
  guestUsers: number
  registeredUsers: number
  products: number
}

async function computeLiveStats(): Promise<AdminStatsPayload> {
  const [orderStats, userStats, productStats] = await Promise.all([
    executeQuery(`
      SELECT 
        COUNT(*) as totalOrders,
        SUM(CASE WHEN status IN ('paid', 'completed') THEN totalAmount ELSE 0 END) as totalRevenue,
        SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) as pendingOrders,
        SUM(CASE WHEN status IN ('paid', 'completed') THEN 1 ELSE 0 END) as completedOrders
      FROM orders
    `).catch(() => [{ totalOrders: 0, totalRevenue: 0, pendingOrders: 0, completedOrders: 0 }]),

    executeQuery(`
      SELECT 
        COUNT(*) as totalUsers,
        SUM(CASE WHEN role = 'admin' THEN 1 ELSE 0 END) as adminUsers,
        SUM(CASE WHEN isGuest = 1 OR isGuest = '1' OR isGuest = true THEN 1 ELSE 0 END) as guestUsers,
        SUM(CASE WHEN isGuest IS NULL OR isGuest = 0 OR isGuest = '0' OR isGuest = false THEN 1 ELSE 0 END) as registeredUsers
      FROM users
    `).catch(() => [{ totalUsers: 0, adminUsers: 0, guestUsers: 0, registeredUsers: 0 }]),

    executeQuery(`SELECT COUNT(*) as totalProducts FROM products WHERE isActive = 1`).catch(() => [{ totalProducts: 0 }])
  ]) as any[]

  const o = orderStats?.[0] || {}
  const u = userStats?.[0] || {}
  const p = productStats?.[0] || {}

  return {
    orders: Number(o.totalOrders || 0),
    revenue: Number(o.totalRevenue || 0),
    pendingOrders: Number(o.pendingOrders || 0),
    completedOrders: Number(o.completedOrders || 0),
    users: Number(u.totalUsers || 0),
    adminUsers: Number(u.adminUsers || 0),
    guestUsers: Number(u.guestUsers || 0),
    registeredUsers: Number(u.registeredUsers || 0),
    products: Number(p.totalProducts || 0),
  }
}

export async function GET(request: NextRequest) {
  try {
    const admin = await isAdminSession()
    if (!admin) {
      return NextResponse.json({ error: 'Admin access required' }, { status: 403 })
    }

    const { searchParams } = new URL(request.url)
    const forceRefresh = searchParams.get('refresh') === '1'

    if (forceRefresh) {
      const live = await computeLiveStats()
      // Reconcile stats_summary row if migration-optimizations has been applied
      await executeQuery(
        `INSERT OR REPLACE INTO stats_summary (
          id, totalOrders, totalRevenue, pendingOrders, completedOrders,
          totalUsers, adminUsers, guestUsers, registeredUsers, activeProducts, updatedAt
        ) VALUES ('global', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          live.orders,
          live.revenue,
          live.pendingOrders,
          live.completedOrders,
          live.users,
          live.adminUsers,
          live.guestUsers,
          live.registeredUsers,
          live.products,
          Date.now(),
        ]
      ).catch(() => {})
      await invalidateEdgeCache([CACHE_KEYS.ADMIN_STATS])
      return NextResponse.json(live, { headers: { 'Cache-Control': 'private, no-store' } })
    }

    const stats = await getCachedJson<AdminStatsPayload>(
      CACHE_KEYS.ADMIN_STATS,
      45,
      async () => {
        // O(1) read from stats_summary trigger table when available
        try {
          const rows = await executeQuery(
            `SELECT totalOrders, totalRevenue, pendingOrders, completedOrders,
                    totalUsers, adminUsers, guestUsers, registeredUsers, activeProducts
             FROM stats_summary WHERE id = 'global' LIMIT 1`
          ) as any[]
          if (rows && rows.length > 0) {
            const s = rows[0]
            return {
              orders: Number(s.totalOrders || 0),
              revenue: Number(s.totalRevenue || 0),
              pendingOrders: Number(s.pendingOrders || 0),
              completedOrders: Number(s.completedOrders || 0),
              users: Number(s.totalUsers || 0),
              adminUsers: Number(s.adminUsers || 0),
              guestUsers: Number(s.guestUsers || 0),
              registeredUsers: Number(s.registeredUsers || 0),
              products: Number(s.activeProducts || 0),
            }
          }
        } catch {
          // stats_summary table not created yet — fall back to live aggregate
        }

        return computeLiveStats()
      }
    )

    return NextResponse.json(stats, {
      headers: { 'Cache-Control': 'private, max-age=15' },
    })
  } catch (error: any) {
    console.error('[Admin Stats Error]:', error)
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
}
