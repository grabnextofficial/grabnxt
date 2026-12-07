export const runtime = 'edge'
export const dynamic = 'force-dynamic'

import { cache } from 'react'
import { Metadata } from 'next'
import { executeQuery } from '@/lib/db'
import { Product } from '@/lib/types'
import { getSiteUrl } from '@/lib/site'
import { normalizeProductData } from '@/lib/image-url'
import { CAPCUT_BONUS_DEFS, CAPCUT_BONUS_FALLBACKS } from '@/lib/capcut-offer'
import { CapcutLandingClient } from './capcut-landing-client'

const FALLBACK_CAPCUT_PRODUCT: Product = {
  id: '298faa46-857d-429a-b01e-a2a50fa0877a',
  slug: 'capcut-pro',
  title: 'Capcut Pro for Android and Windows - Without VPN',
  description:
    'CapCut Pro Lifetime Access for Windows & Android without VPN. Includes FREE 70GB+ Video Editing Bundle & Filmora 15 AI.',
  price: 149,
  originalPrice: 999,
  category: 'general',
  tags: ['Capcut Pro', 'CapCut Windows', 'CapCut Android', 'No VPN'],
  imageUrl: '/products/1789566923095-product-c5c2cd16.webp',
  images: ['/products/1789566923095-product-c5c2cd16.webp'],
  videoUrl: 'https://youtube.com/shorts/aHW1aJq2m-Q?si=aA-LW4z63Sykfe8M',
  proofImages: [
    '/products/1794910433034-user_feedback_2.webp',
    '/products/1794910741174-capcut_pro_.webp',
    '/images/capcut-pro/proof-wa-1.jpg',
    '/images/capcut-pro/proof-wa-2.jpg',
    '/images/capcut-pro/proof-wa-3.jpg',
    '/images/capcut-pro/proof-wa-4.jpg',
  ],
  downloadUrl: '',
  createdAt: new Date(),
  updatedAt: new Date(),
  isActive: true,
  salesCount: 4820,
  pageType: 'landing',
  createdBy: 'admin',
  enableDiscountPopup: false,
  discountPopupType: 'percentage',
  discountPopupPercent: 50,
  discountPopupAmount: 0,
  discountPopupCoupon: 'SAVE50',
  discountPopupTimerMinutes: 10,
  discountPopupDelaySeconds: 30,
  discountPopupHeadline: '',
  metaPixelId: '1004524488604833',
}

function tryParse(str: string) {
  try {
    return JSON.parse(str)
  } catch {
    return []
  }
}

const getCapcutProduct = cache(async (): Promise<Product> => {
  try {
    const results = await executeQuery('SELECT * FROM products WHERE slug = ? LIMIT 1', ['capcut-pro'])
    if (!results || results.length === 0) return FALLBACK_CAPCUT_PRODUCT

    const row = results[0]
    const normalized = normalizeProductData({
      ...row,
      tags: row.tags ? tryParse(row.tags) : ['Capcut Pro'],
      images: row.images ? tryParse(row.images) : row.imageUrl ? [row.imageUrl] : [],
      proofImages: row.proofImages ? tryParse(row.proofImages) : [],
      videoUrl: row.videoUrl || FALLBACK_CAPCUT_PRODUCT.videoUrl,
      isActive: Boolean(row.isActive),
      price: row.price !== null && row.price !== undefined ? Number(row.price) : 149,
      originalPrice: row.originalPrice ? Number(row.originalPrice) : null,
      salesCount: Number(row.salesCount || 0),
      pageType: row.pageType || 'landing',
      enableDiscountPopup: Boolean(row.enableDiscountPopup),
      discountPopupType: row.discountPopupType || 'percentage',
      discountPopupPercent: Number(row.discountPopupPercent ?? 50),
      discountPopupAmount: Number(row.discountPopupAmount ?? 0),
      discountPopupCoupon: row.discountPopupCoupon || 'SAVE50',
      discountPopupTimerMinutes: Number(row.discountPopupTimerMinutes ?? 10),
      discountPopupDelaySeconds: Number(row.discountPopupDelaySeconds ?? 30),
      discountPopupHeadline: row.discountPopupHeadline || '',
      metaPixelId: row.metaPixelId || null,
    }) as Product

    delete (normalized as any).downloadUrl
    return normalized
  } catch {
    return FALLBACK_CAPCUT_PRODUCT
  }
})

export async function generateMetadata(): Promise<Metadata> {
  const product = await getCapcutProduct()
  const siteUrl = getSiteUrl()
  const canonicalUrl = `${siteUrl}/capcut-pro`
  const priceStr = `₹${product.price}`
  const title = `CapCut Pro (Windows + Android) Without VPN - ${priceStr}`
  const description = `Get CapCut Pro Lifetime Access for Windows & Android without VPN at ${priceStr}. Plus FREE 70GB+ Editing Bundle & Filmora 15 AI. Instant UPI Delivery.`

  return {
    title,
    description,
    keywords: [
      'capcut pro without vpn india',
      'capcut pro android windows lifetime',
      'capcut pro download india',
      'capcut pro + filmora 15 free',
      'capcut pro editing bundle grabnext',
      'buy capcut pro online upi',
    ],
    alternates: {
      canonical: canonicalUrl,
    },
    openGraph: {
      title: `${title} | Grabnext`,
      description,
      url: canonicalUrl,
      siteName: 'Grabnext',
      locale: 'en_IN',
      type: 'website',
      images: [
        {
          url: `${siteUrl}/images/capcut-pro/hero-combo.jpg`,
          width: 1408,
          height: 768,
          alt: 'CapCut Pro Windows & Android Without VPN + Free Bonuses',
        },
      ],
    },
    twitter: {
      card: 'summary_large_image',
      title: `${title} | Grabnext`,
      description,
      images: [`${siteUrl}/images/capcut-pro/hero-combo.jpg`],
    },
    robots: {
      index: true,
      follow: true,
    },
  }
}

const getCapcutBonusProducts = cache(async (): Promise<Product[]> => {
  try {
    const bonusIds = CAPCUT_BONUS_DEFS.map((b) => b.id)
    const bonusSlugs = CAPCUT_BONUS_DEFS.map((b) => b.slug)
    const rows = await executeQuery(
      `SELECT id, slug, title, price, originalPrice, category, imageUrl FROM products WHERE id IN (?, ?) OR slug IN (?, ?)`,
      [...bonusIds, ...bonusSlugs]
    )
    if (!Array.isArray(rows) || rows.length === 0) return CAPCUT_BONUS_FALLBACKS
    return CAPCUT_BONUS_DEFS.map((def, i) => {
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
  } catch {
    return CAPCUT_BONUS_FALLBACKS
  }
})

export default async function CapcutProLandingPage() {
  const [product, bonusProducts] = await Promise.all([getCapcutProduct(), getCapcutBonusProducts()])
  const siteUrl = getSiteUrl()
  const productUrl = `${siteUrl}/capcut-pro`

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            '@context': 'https://schema.org/',
            '@type': 'Product',
            name: product.title,
            description:
              'CapCut Pro Lifetime Access for Windows & Android without VPN. Includes FREE 70GB+ Video Editing Bundle & Filmora 15 AI.',
            image: [
              `${siteUrl}/images/capcut-pro/hero-combo.jpg`,
              `${siteUrl}/images/capcut-pro/win-live-editor.jpg`,
            ],
            sku: 'capcut-pro',
            mpn: product.id,
            brand: { '@type': 'Brand', name: 'Grabnext' },
            url: productUrl,
            offers: {
              '@type': 'Offer',
              url: productUrl,
              priceCurrency: 'INR',
              price: product.price,
              availability: 'https://schema.org/InStock',
              itemCondition: 'https://schema.org/NewCondition',
            },
            aggregateRating: {
              '@type': 'AggregateRating',
              ratingValue: '4.9',
              reviewCount: 4820,
              bestRating: '5',
              worstRating: '1',
            },
          }),
        }}
      />
      <CapcutLandingClient initialProduct={product} bonusProducts={bonusProducts} />
    </>
  )
}
