export const runtime = 'edge'
import { NextRequest, NextResponse } from 'next/server'
import { executeQuery } from '@/lib/db'
import { normalizeProductData } from '@/lib/image-url'
import { isAdminSession } from '@/lib/admin-auth'
import { invalidateHomeCache } from '@/lib/home-data'
import { CACHE_KEYS, invalidateEdgeCache } from '@/lib/edge-cache'

export const dynamic = 'force-dynamic'

function makeSlug(title: string): string {
  return title.toLowerCase().replace(/[^a-z0-9\s-]/g, '').trim().replace(/\s+/g, '-').replace(/-+/g, '-').slice(0, 80)
}
function sanitizeSlug(raw: string): string {
  return raw.toLowerCase().trim().replace(/[^a-z0-9\s-]/g, '').replace(/\s+/g, '-').replace(/-+/g, '-').replace(/^-+|-+$/g, '').slice(0, 120)
}
function tryParse(str: string) { try { return JSON.parse(str) } catch { return [] } }

// GET /api/products/[id]  — supports both ID and slug lookup (including old slugs)
export async function GET(request: NextRequest, { params }: { params: { id: string } }) {
  try {
    const p = params.id
    // Try by slug first, then by id
    let results = await executeQuery('SELECT * FROM products WHERE slug = ? LIMIT 1', [p])
    if (!results || results.length === 0) {
      results = await executeQuery('SELECT * FROM products WHERE id = ? LIMIT 1', [p])
    }
    if (!results || results.length === 0) {
      try {
        results = await executeQuery(
          'SELECT prod.* FROM products prod INNER JOIN product_slug_redirects r ON r.productId = prod.id WHERE r.oldSlug = ? LIMIT 1',
          [p]
        )
      } catch {}
    }
    if (!results || results.length === 0) {
      const parts = p.split('-')
      const lastPart = parts[parts.length - 1]
      if (lastPart && lastPart.length >= 6) {
        results = await executeQuery('SELECT * FROM products WHERE id LIKE ? LIMIT 1', [lastPart + '%'])
      }
    }
    if (!results || results.length === 0) {
      const cleanTitle = p.replace(/-[a-f0-9]{6,}$/i, '').replace(/-/g, ' ').trim()
      if (cleanTitle.length >= 3) {
        results = await executeQuery('SELECT * FROM products WHERE title LIKE ? LIMIT 1', [`%${cleanTitle}%`])
      }
    }
    if (!results || results.length === 0) return NextResponse.json({ error: 'Product not found' }, { status: 404 })

    const isAdmin = await isAdminSession()
    const row = results[0]
    const normalized = normalizeProductData({
      ...row,
      tags: row.tags ? tryParse(row.tags) : [],
      images: row.images ? tryParse(row.images) : (row.imageUrl ? [row.imageUrl] : []),
      proofImages: row.proofImages ? tryParse(row.proofImages) : [],
      videoUrl: row.videoUrl || "",
      isActive: Boolean(row.isActive),
      price: Number(row.price),
      originalPrice: row.originalPrice ? Number(row.originalPrice) : null,
      salesCount: Number(row.salesCount),
      displayOrder: Number(row.displayOrder || 0),
      enableDiscountPopup: Boolean(row.enableDiscountPopup),
      discountPopupType: row.discountPopupType || 'percentage',
      discountPopupPercent: Number(row.discountPopupPercent || 50),
      discountPopupAmount: Number(row.discountPopupAmount || 0),
      discountPopupCoupon: row.discountPopupCoupon || 'SAVE50',
      discountPopupTimerMinutes: Number(row.discountPopupTimerMinutes || 10),
      discountPopupDelaySeconds: Number(row.discountPopupDelaySeconds || 30),
      discountPopupHeadline: row.discountPopupHeadline || '',
      metaPixelId: row.metaPixelId || null,
    })

    if (!isAdmin) {
      delete (normalized as any).downloadUrl
    }

    return NextResponse.json(normalized, {
      headers: {
        'Cache-Control': isAdmin
          ? 'private, no-store'
          : 'public, s-maxage=60, stale-while-revalidate=300',
      }
    })
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
}

// PUT /api/products/[id]
export async function PUT(request: NextRequest, { params }: { params: { id: string } }) {
  try {
    const isAdmin = await isAdminSession()
    if (!isAdmin) {
      return NextResponse.json({ error: 'Unauthorized: Admin access required' }, { status: 403 })
    }

    const data = await request.json()
    const now = Date.now()
    
    // Fetch the existing product's slug; allow admin to update it while preserving old slug redirects
    const existing = await executeQuery('SELECT slug FROM products WHERE id = ? LIMIT 1', [params.id])
    const existingSlug = existing && existing[0]?.slug ? String(existing[0].slug) : ''
    const requestedSlug = data.slug !== undefined && data.slug !== null ? sanitizeSlug(String(data.slug)) : ''
    let slug = requestedSlug || existingSlug
    if (!slug) {
      slug = makeSlug(data.title || 'product') + '-' + params.id.slice(0, 6)
    }

    if (slug !== existingSlug) {
      const duplicate = await executeQuery('SELECT id FROM products WHERE slug = ? AND id != ? LIMIT 1', [slug, params.id]).catch(() => [])
      if (Array.isArray(duplicate) && duplicate.length > 0) {
        return NextResponse.json({ error: 'This product slug is already in use by another product. Please choose a different slug.' }, { status: 409 })
      }
      // Preserve old slug in redirect table so running ads / old links never break
      if (existingSlug) {
        try {
          await executeQuery(
            `CREATE TABLE IF NOT EXISTS product_slug_redirects (oldSlug TEXT PRIMARY KEY, productId TEXT NOT NULL, createdAt INTEGER)`
          )
          await executeQuery(
            'INSERT OR REPLACE INTO product_slug_redirects (oldSlug, productId, createdAt) VALUES (?, ?, ?)',
            [existingSlug, params.id, now]
          )
          await executeQuery(
            'DELETE FROM product_slug_redirects WHERE oldSlug = ? AND productId = ?',
            [slug, params.id]
          ).catch(() => {})
        } catch (err) {
          console.warn('[Products PUT] Failed to record old slug redirect:', err)
        }
      }
    }

    const images = data.images && data.images.length > 0 ? data.images : (data.imageUrl ? [data.imageUrl] : [])
    const imageUrl = images[0] || data.imageUrl || ''
    const displayOrder = typeof data.displayOrder === 'number' ? data.displayOrder : (parseInt(data.displayOrder, 10) || 0)
    const videoUrl = data.videoUrl !== undefined ? (data.videoUrl ? String(data.videoUrl).trim() : null) : null
    const proofImages = Array.isArray(data.proofImages) ? data.proofImages : []
    const enableDiscountPopup = data.enableDiscountPopup !== undefined ? (data.enableDiscountPopup ? 1 : 0) : 0
    const discountPopupType = data.discountPopupType === 'fixed' ? 'fixed' : 'percentage'
    const discountPopupPercent = typeof data.discountPopupPercent === 'number' ? data.discountPopupPercent : (parseInt(data.discountPopupPercent, 10) || 50)
    const discountPopupAmount = typeof data.discountPopupAmount === 'number' ? data.discountPopupAmount : (parseFloat(data.discountPopupAmount) || 0)
    const discountPopupCoupon = (data.discountPopupCoupon || (discountPopupType === 'fixed' ? 'FLAT' : 'SAVE50')).trim().toUpperCase()
    const discountPopupTimerMinutes = typeof data.discountPopupTimerMinutes === 'number' ? data.discountPopupTimerMinutes : (parseInt(data.discountPopupTimerMinutes, 10) || 10)
    const discountPopupDelaySeconds = typeof data.discountPopupDelaySeconds === 'number' ? data.discountPopupDelaySeconds : (parseInt(data.discountPopupDelaySeconds, 10) || 30)
    const discountPopupHeadline = data.discountPopupHeadline ? String(data.discountPopupHeadline).trim() : null
    const metaPixelId = data.metaPixelId !== undefined ? (data.metaPixelId ? String(data.metaPixelId).trim() : null) : null

    // Ensure columns exist
    await executeQuery('ALTER TABLE products ADD COLUMN displayOrder INTEGER DEFAULT 0').catch(() => {})
    await executeQuery('ALTER TABLE products ADD COLUMN videoUrl TEXT').catch(() => {})
    await executeQuery('ALTER TABLE products ADD COLUMN proofImages TEXT').catch(() => {})
    await executeQuery('ALTER TABLE products ADD COLUMN enableDiscountPopup INTEGER DEFAULT 0').catch(() => {})
    await executeQuery("ALTER TABLE products ADD COLUMN discountPopupType TEXT DEFAULT 'percentage'").catch(() => {})
    await executeQuery('ALTER TABLE products ADD COLUMN discountPopupPercent INTEGER DEFAULT 50').catch(() => {})
    await executeQuery('ALTER TABLE products ADD COLUMN discountPopupAmount REAL DEFAULT 0').catch(() => {})
    await executeQuery("ALTER TABLE products ADD COLUMN discountPopupCoupon TEXT DEFAULT 'SAVE50'").catch(() => {})
    await executeQuery('ALTER TABLE products ADD COLUMN discountPopupTimerMinutes INTEGER DEFAULT 10').catch(() => {})
    await executeQuery('ALTER TABLE products ADD COLUMN discountPopupDelaySeconds INTEGER DEFAULT 30').catch(() => {})
    await executeQuery('ALTER TABLE products ADD COLUMN discountPopupHeadline TEXT').catch(() => {})
    await executeQuery('ALTER TABLE products ADD COLUMN metaPixelId TEXT').catch(() => {})

    try {
      await executeQuery(
        `UPDATE products SET title=?, description=?, price=?, originalPrice=?, category=?, tags=?, imageUrl=?, images=?, videoUrl=?, proofImages=?, slug=?, downloadUrl=?, isActive=?, pageCode=?, pageType=?, displayOrder=?, enableDiscountPopup=?, discountPopupType=?, discountPopupPercent=?, discountPopupAmount=?, discountPopupCoupon=?, discountPopupTimerMinutes=?, discountPopupDelaySeconds=?, discountPopupHeadline=?, metaPixelId=?, updatedAt=? WHERE id=?`,
        [data.title, data.description || '', data.price, data.originalPrice || null, data.category,
        JSON.stringify(data.tags || []), imageUrl, JSON.stringify(images), videoUrl, JSON.stringify(proofImages), slug,
        data.downloadUrl || '', data.isActive ? 1 : 0, data.pageCode || null, data.pageType || 'shop', displayOrder,
        enableDiscountPopup, discountPopupType, discountPopupPercent, discountPopupAmount, discountPopupCoupon, discountPopupTimerMinutes, discountPopupDelaySeconds, discountPopupHeadline, metaPixelId, now, params.id]
      )
    } catch (err: any) {
      await executeQuery(
        `UPDATE products SET title=?, description=?, price=?, originalPrice=?, category=?, tags=?, imageUrl=?, images=?, videoUrl=?, proofImages=?, slug=?, downloadUrl=?, isActive=?, pageCode=?, pageType=?, displayOrder=?, enableDiscountPopup=?, discountPopupPercent=?, discountPopupCoupon=?, discountPopupTimerMinutes=?, discountPopupDelaySeconds=?, discountPopupHeadline=?, metaPixelId=?, updatedAt=? WHERE id=?`,
        [data.title, data.description || '', data.price, data.originalPrice || null, data.category,
        JSON.stringify(data.tags || []), imageUrl, JSON.stringify(images), videoUrl, JSON.stringify(proofImages), slug,
        data.downloadUrl || '', data.isActive ? 1 : 0, data.pageCode || null, data.pageType || 'shop', displayOrder,
        enableDiscountPopup, discountPopupPercent, discountPopupCoupon, discountPopupTimerMinutes, discountPopupDelaySeconds, discountPopupHeadline, metaPixelId, now, params.id]
      ).catch(async () => {
        await executeQuery(
          `UPDATE products SET title=?, description=?, price=?, originalPrice=?, category=?, tags=?, imageUrl=?, images=?, videoUrl=?, proofImages=?, slug=?, downloadUrl=?, isActive=?, pageCode=?, pageType=?, displayOrder=?, updatedAt=? WHERE id=?`,
          [data.title, data.description || '', data.price, data.originalPrice || null, data.category,
          JSON.stringify(data.tags || []), imageUrl, JSON.stringify(images), videoUrl, JSON.stringify(proofImages), slug,
          data.downloadUrl || '', data.isActive ? 1 : 0, data.pageCode || null, data.pageType || 'shop', displayOrder, now, params.id]
        ).catch(async () => {
          await executeQuery(
            `UPDATE products SET title=?, description=?, price=?, originalPrice=?, category=?, tags=?, imageUrl=?, images=?, slug=?, downloadUrl=?, isActive=?, pageCode=?, pageType=?, updatedAt=? WHERE id=?`,
            [data.title, data.description || '', data.price, data.originalPrice || null, data.category,
            JSON.stringify(data.tags || []), imageUrl, JSON.stringify(images), slug,
            data.downloadUrl || '', data.isActive ? 1 : 0, data.pageCode || null, data.pageType || 'shop', now, params.id]
          )
        })
      })
    }

    if (data.setupNote !== undefined) {
      const setupNote = data.setupNote ? String(data.setupNote).trim() : null
      await executeQuery('UPDATE products SET setupNote = ? WHERE id = ?', [setupNote, params.id]).catch(() => {})
    }

    await Promise.all([invalidateHomeCache(), invalidateEdgeCache([CACHE_KEYS.ADMIN_STATS])])

    return NextResponse.json({ success: true, slug })
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
}

// PATCH /api/products/[id] — Quick toggle of fields (e.g. discount popup, pageType)
export async function PATCH(request: NextRequest, { params }: { params: { id: string } }) {
  try {
    const isAdmin = await isAdminSession()
    if (!isAdmin) {
      return NextResponse.json({ error: 'Unauthorized: Admin access required' }, { status: 403 })
    }

    const data = await request.json()
    const now = Date.now()
    const result: Record<string, any> = { success: true }

    if (data.enableDiscountPopup !== undefined) {
      await executeQuery('ALTER TABLE products ADD COLUMN enableDiscountPopup INTEGER DEFAULT 0').catch(() => {})
      const val = data.enableDiscountPopup ? 1 : 0
      await executeQuery('UPDATE products SET enableDiscountPopup = ?, updatedAt = ? WHERE id = ?', [val, now, params.id])
      result.enableDiscountPopup = val
    }

    if (data.pageType !== undefined) {
      await executeQuery("ALTER TABLE products ADD COLUMN pageType TEXT DEFAULT 'shop'").catch(() => {})
      const pageTypeVal = data.pageType === 'landing' ? 'landing' : 'shop'
      await executeQuery('UPDATE products SET pageType = ?, updatedAt = ? WHERE id = ?', [pageTypeVal, now, params.id])
      result.pageType = pageTypeVal
    }

    await Promise.all([invalidateHomeCache(), invalidateEdgeCache([CACHE_KEYS.ADMIN_STATS])])

    return NextResponse.json(result)
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
}

// DELETE /api/products/[id]
export async function DELETE(request: NextRequest, { params }: { params: { id: string } }) {
  try {
    const isAdmin = await isAdminSession()
    if (!isAdmin) {
      return NextResponse.json({ error: 'Unauthorized: Admin access required' }, { status: 403 })
    }

    await executeQuery('DELETE FROM products WHERE id = ?', [params.id])
    await Promise.all([invalidateHomeCache(), invalidateEdgeCache([CACHE_KEYS.ADMIN_STATS])])
    return NextResponse.json({ success: true })
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
}
