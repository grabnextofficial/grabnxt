export const runtime = 'edge'
export const dynamic = 'force-dynamic'
import { cache } from 'react'
import { Metadata, ResolvingMetadata } from 'next'
import { notFound } from 'next/navigation'
import { executeQuery } from '@/lib/db'
import { ProductDetailView } from './product-detail-view'
import { LandingPageView } from './landing-page-view'
import { CapcutLandingClient } from '@/app/capcut-pro/capcut-landing-client'
import { CAPCUT_BONUS_DEFS, CAPCUT_BONUS_FALLBACKS, isCapcutProProduct } from '@/lib/capcut-offer'
import { Product } from '@/lib/types'
import { getSiteUrl } from '@/lib/site'
import { normalizeProductData } from '@/lib/image-url'

type Props = {
    params: { id: string }
    searchParams: { [key: string]: string | string[] | undefined }
}

function tryParse(str: string) { try { return JSON.parse(str) } catch { return [] } }

// Deduplicate D1 lookup between generateMetadata and ProductPage within the same request
const getProduct = cache(async (id: string): Promise<Product | null> => {
    try {
        // 1. Try by exact slug
        let results = await executeQuery('SELECT * FROM products WHERE slug = ? LIMIT 1', [id])
        
        // 2. Try by exact id
        if (!results || results.length === 0) {
            results = await executeQuery('SELECT * FROM products WHERE id = ? LIMIT 1', [id])
        }

        // 2b. Try by historical slug redirect (preserves old ad/shared links when slug is edited)
        if (!results || results.length === 0) {
            try {
                results = await executeQuery(
                    'SELECT p.* FROM products p INNER JOIN product_slug_redirects r ON r.productId = p.id WHERE r.oldSlug = ? LIMIT 1',
                    [id]
                )
            } catch {}
        }

        // 3. Fallback: extract 6-character hex suffix from slug (e.g. video-editing-assets-bundle-68ab54 -> 68ab54)
        if (!results || results.length === 0) {
            const parts = id.split('-')
            const lastPart = parts[parts.length - 1]
            if (lastPart && lastPart.length >= 6) {
                results = await executeQuery('SELECT * FROM products WHERE id LIKE ? LIMIT 1', [lastPart + '%'])
            }
        }

        // 4. Fallback: match by partial slug or cleaned title keywords
        if (!results || results.length === 0) {
            const cleanTitle = id.replace(/-[a-f0-9]{6,}$/i, '').replace(/-/g, ' ').trim()
            if (cleanTitle.length >= 3) {
                results = await executeQuery('SELECT * FROM products WHERE title LIKE ? LIMIT 1', [`%${cleanTitle}%`])
            }
        }

        if (!results || results.length === 0) return null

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
            pageType: row.pageType || 'shop',
            enableDiscountPopup: Boolean(row.enableDiscountPopup),
            discountPopupType: row.discountPopupType || 'percentage',
            discountPopupPercent: Number(row.discountPopupPercent || 50),
            discountPopupAmount: Number(row.discountPopupAmount || 0),
            discountPopupCoupon: row.discountPopupCoupon || 'SAVE50',
            discountPopupTimerMinutes: Number(row.discountPopupTimerMinutes || 10),
            discountPopupDelaySeconds: Number(row.discountPopupDelaySeconds || 30),
            discountPopupHeadline: row.discountPopupHeadline || '',
        }) as Product
        // Never expose paid downloadUrl in public SSR product payload
        delete (normalized as any).downloadUrl
        return normalized
    } catch (error) {
        console.error("Error fetching product:", error)
        return null
    }
})

export async function generateMetadata(
    { params }: Props,
    parent: ResolvingMetadata
): Promise<Metadata> {
    const id = params.id
    const product = await getProduct(id)

    if (!product) {
        return {
            title: 'Product Not Found - Grabnext',
            description: 'The product you are looking for could not be found on Grabnext.',
        }
    }

    const images = Array.isArray((product as any).images)
        ? (product as any).images
        : (product.imageUrl ? [product.imageUrl] : [])
    const previousImages = (await parent).openGraph?.images || []

    const cleanTitle = product.title.replace(/\s+/g, ' ').trim()

    // Strip HTML tags (and embedded style/script blocks) and normalize description to 140-160 characters
    let cleanDescription = product.description
        ? product.description
            .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, ' ')
            .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, ' ')
            .replace(/<[^>]*>/g, ' ')
            .replace(/\s+/g, ' ')
            .trim()
        : ''

    if (cleanDescription.length < 80) {
        cleanDescription = `Buy ${cleanTitle} online in India at ₹${product.price}. Instant digital download with lifetime access and secure UPI payment on Grabnext.`
    }
    if (cleanDescription.length > 155) {
        cleanDescription = cleanDescription.substring(0, 152).trim() + '...'
    }

    // Keep title concise so when combined with "%s | Grabnext" it stays under 60 chars
    const maxTitleLen = 36
    const truncatedTitle = cleanTitle.length > maxTitleLen ? `${cleanTitle.substring(0, maxTitleLen - 3)}...` : cleanTitle
    const pageTitle = `${truncatedTitle} - ₹${product.price}`

    // Product-specific target keyword mapping for Grabnext store
    const titleLower = product.title.toLowerCase()
    const customKeywords: string[] = []

    if (titleLower.includes('wedding')) {
        customKeywords.push('wedding planner templates', 'canva wedding invitation bundle', 'wedding graphic assets india', 'marriage album psd templates', 'wedding video assets')
    } else if (titleLower.includes('video editing')) {
        customKeywords.push('video editing assets bundle', 'premiere pro transitions pack', 'after effects fx presets', 'cinematic luts download', 'editing sound effects sfx', 'video editing bundle india')
    } else if (titleLower.includes('canva')) {
        customKeywords.push('canva ad creative bundle', 'canva templates pack cheap india', 'social media canva designs', 'instagram reels template bundle')
    } else if (titleLower.includes('whatsapp')) {
        customKeywords.push('whatsapp bulk sender software', 'whatsapp crm automation tool', 'whatsapp marketing software india', 'unlimited whatsapp message sender')
    } else if (titleLower.includes('adobe')) {
        customKeywords.push('adobe creative cloud collection', 'adobe software bundle lifetime access', 'photoshop premiere pro illustrator pack', 'preactivated adobe software india')
    } else if (titleLower.includes('lightroom') || titleLower.includes('preset')) {
        customKeywords.push('lightroom presets bundle', 'cinematic dng presets download', 'wedding photo lightroom presets', 'instagram aesthetic presets')
    } else if (titleLower.includes('font')) {
        customKeywords.push('30000 fonts collection download', 'photoshop calligraphic fonts pack', 'canva premium fonts bundle', 'hindi english fonts download')
    } else if (titleLower.includes('landing page')) {
        customKeywords.push('landing page templates bundle', 'elementor json templates pack', 'high converting sales page templates')
    } else if (titleLower.includes('excel')) {
        customKeywords.push('excel shortcut keys PDF cheat sheet', 'advanced excel formula guide', 'excel templates bundle india')
    } else if (titleLower.includes('claude')) {
        customKeywords.push('claude ai skills bundle', 'prompt engineering templates pack', 'ai automation workflows bundle')
    }

    // Build exhaustive keyword list for AI and search discovery
    const keywordParts = [
        product.title,
        product.category,
        `buy ${product.title}`,
        `buy ${product.title} online india`,
        `${product.title} price in rupees`,
        `${product.title} download link`,
        `${product.category} digital download`,
        `best ${product.category} bundle`,
        `${product.title} cheap india`,
        'grabnext',
        'grabnext store',
        'digital download',
        'instant upi delivery',
        'buy online india',
        ...customKeywords
    ]
    if ((product as any).tags && Array.isArray((product as any).tags)) {
        keywordParts.push(...(product as any).tags)
    }
    const keywords = Array.from(new Set(keywordParts.filter(Boolean))).join(', ')

    const siteUrl = getSiteUrl()
    const canonicalUrl = `${siteUrl}/products/${(product as any).slug || product.id}`
    const priceStr = `₹${product.price}`

    return {
        title: pageTitle,
        description: cleanDescription,
        keywords,
        authors: [{ name: 'Grabnext', url: siteUrl }],
        creator: 'Grabnext',
        publisher: 'Grabnext',
        category: product.category,
        openGraph: {
            title: `${product.title} | ${priceStr} - Instant UPI Download | Grabnext`,
            description: cleanDescription,
            images: [...images, ...previousImages],
            type: 'website',
            url: canonicalUrl,
            siteName: 'Grabnext',
            locale: 'en_IN',
        },
        twitter: {
            card: 'summary_large_image',
            title: `${product.title} | ${priceStr} - Grabnext`,
            description: cleanDescription,
            images: images,
            site: '@grabnext',
            creator: '@grabnext',
        },
        alternates: {
            canonical: canonicalUrl,
        },
        robots: {
            index: true,
            follow: true,
            googleBot: {
                index: true,
                follow: true,
                'max-image-preview': 'large',
                'max-snippet': -1,
                'max-video-preview': -1,
            },
        },
        other: {
            'product:price:amount': product.price.toString(),
            'product:price:currency': 'INR',
            'product:availability': product.isActive ? 'in stock' : 'out of stock',
            'product:condition': 'new',
            'product:category': product.category || '',
            'ai:summary': cleanDescription,
            'ai:price': priceStr,
            'ai:category': product.category || '',
            'ai:keywords': keywords
        }
    }
}

export default async function Page({ params }: Props) {
    const product = await getProduct(params.id)

    // ── CRITICAL NULL GUARD ─────────────────────────────────────────────────
    // Without this, passing null to ProductDetailView crashes with:
    // "TypeError: Cannot read properties of null (reading 'images')"
    if (!product) {
        notFound()
    }

    // If pageType is 'landing', render CapCut Pro custom funnel directly on /products/capcut-pro (0 redirect, 0 extra loading) or generic builder
    if (product.pageType === 'landing') {
        if (isCapcutProProduct(product)) {
            let bonusProducts: Product[] = CAPCUT_BONUS_FALLBACKS
            try {
                const bonusIds = CAPCUT_BONUS_DEFS.map((b) => b.id)
                const bonusSlugs = CAPCUT_BONUS_DEFS.map((b) => b.slug)
                const rows = await executeQuery(
                    `SELECT id, slug, title, price, originalPrice, category, imageUrl FROM products WHERE id IN (?, ?) OR slug IN (?, ?)`,
                    [...bonusIds, ...bonusSlugs]
                )
                if (Array.isArray(rows) && rows.length > 0) {
                    bonusProducts = CAPCUT_BONUS_DEFS.map((def, i) => {
                        const match = rows.find(
                            (r: any) =>
                                String(r.id || '').toLowerCase() === def.id ||
                                String(r.slug || '').toLowerCase() === def.slug
                        )
                        const fb = CAPCUT_BONUS_FALLBACKS[i]
                        if (!match) return fb
                        const norm = normalizeProductData(match)
                        return {
                            ...fb,
                            id: norm.id || fb.id,
                            slug: norm.slug || fb.slug,
                            title: norm.title || fb.title,
                            price: 0,
                            originalPrice: Number(norm.price) || Number(norm.originalPrice) || fb.originalPrice,
                            imageUrl: norm.imageUrl || fb.imageUrl,
                        }
                    })
                }
            } catch {}

            return <CapcutLandingClient initialProduct={product} bonusProducts={bonusProducts} />
        }
        return <LandingPageView product={product} />
    }

    // Strip HTML for clean structured data description
    const cleanDesc = product.description
        ? product.description
            .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, ' ')
            .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, ' ')
            .replace(/<[^>]*>/g, ' ')
            .replace(/\s+/g, ' ')
            .trim()
        : ''

    const productImages: string[] =
        Array.isArray((product as any).images) && (product as any).images.length > 0
            ? (product as any).images.filter(Boolean)
            : product.imageUrl
                ? [product.imageUrl]
                : []

    const siteUrl = getSiteUrl()
    const productUrl = `${siteUrl}/products/${(product as any).slug || product.id}`

    return (
        <>
            <script
                type="application/ld+json"
                dangerouslySetInnerHTML={{
                    __html: JSON.stringify({
                        "@context": "https://schema.org/",
                        "@type": "Product",
                        "name": product.title,
                        "description": cleanDesc,
                        "image": productImages,
                        "sku": (product as any).slug || product.id,
                        "mpn": product.id,
                        "brand": {
                            "@type": "Brand",
                            "name": "Grabnext"
                        },
                        "category": product.category,
                        "url": productUrl,
                        "offers": {
                            "@type": "Offer",
                            "url": productUrl,
                            "priceCurrency": "INR",
                            "price": product.price,
                            "priceValidUntil": new Date(Date.now() + 90 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
                            "availability": product.isActive
                                ? "https://schema.org/InStock"
                                : "https://schema.org/OutOfStock",
                            "itemCondition": "https://schema.org/NewCondition",
                            "seller": {
                                "@type": "Organization",
                                "name": "Grabnext",
                                "url": siteUrl
                            }
                        },
                        "aggregateRating": {
                            "@type": "AggregateRating",
                            "ratingValue": "4.9",
                            "reviewCount": product.salesCount && product.salesCount > 0 ? product.salesCount : 48,
                            "bestRating": "5",
                            "worstRating": "1"
                        },
                        "review": [
                            {
                                "@type": "Review",
                                "author": { "@type": "Person", "name": "Rahul Verma" },
                                "datePublished": "2026-01-15",
                                "reviewBody": "Awesome digital product bundle! Got instant download link right after UPI payment.",
                                "reviewRating": {
                                    "@type": "Rating",
                                    "ratingValue": "5",
                                    "bestRating": "5"
                                }
                            }
                        ],
                        ...(product.tags && Array.isArray(product.tags) && product.tags.length > 0
                            ? { "keywords": product.tags.join(', ') }
                            : {})
                    })
                }}
            />
            <ProductDetailView product={product} id={params.id} />
        </>
    )
}
