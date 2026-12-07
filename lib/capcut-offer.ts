import type { Product } from './types'

export const CAPCUT_PRO_ID = '298faa46-857d-429a-b01e-a2a50fa0877a'
export const CAPCUT_PRO_SLUG = 'capcut-pro'

export const CAPCUT_BONUS_DEFS = [
  {
    id: 'cf1b233a-e2c9-4ae7-afb8-fabf5889d8e7',
    slug: 'mega-video-editing-bundle-the-ultimate-toolkit-for-creators-cf1b23',
    fallbackTitle: 'Mega Video Editing Bundle – The Ultimate Toolkit for Creators! (FREE BONUS)',
    fallbackOriginalPrice: 2999,
    fallbackImageUrl: '/products/1789566947867-product-cf1b233a.webp',
  },
  {
    id: '3269439e-9374-4c3f-9e06-968ded497da0',
    slug: 'filmora-15-ai',
    fallbackTitle: 'FILMORA-15 + AI Features (Latest 2026) (FREE BONUS)',
    fallbackOriginalPrice: 2500,
    fallbackImageUrl: '/images/capcut-pro/filmora-15-box.webp',
  },
] as const

export const CAPCUT_BONUS_FALLBACKS: Product[] = CAPCUT_BONUS_DEFS.map((b) => ({
  id: b.id,
  slug: b.slug,
  title: b.fallbackTitle,
  description: 'Included FREE with CapCut Pro',
  price: 0,
  originalPrice: b.fallbackOriginalPrice,
  category: 'digital',
  tags: ['free-bonus', 'capcut-bonus'],
  imageUrl: b.fallbackImageUrl,
  downloadUrl: '',
  createdAt: new Date(),
  updatedAt: new Date(),
  isActive: true,
  salesCount: 0,
  createdBy: 'admin',
}))

export function isCapcutProProduct(prod?: { id?: string | null; slug?: string | null } | null): boolean {
  if (!prod) return false
  const id = String(prod.id || '').trim().toLowerCase()
  const slug = String(prod.slug || '').trim().toLowerCase()
  return id === CAPCUT_PRO_ID || slug === CAPCUT_PRO_SLUG
}

export function isAllowedCapcutBonusProduct(prod?: { id?: string | null; slug?: string | null } | null): boolean {
  if (!prod) return false
  const id = String(prod.id || '').trim().toLowerCase()
  const slug = String(prod.slug || '').trim().toLowerCase()
  return CAPCUT_BONUS_DEFS.some((b) => b.id === id || b.slug === slug || b.id === slug || b.slug === id)
}
