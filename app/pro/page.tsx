export const runtime = "edge"
export const dynamic = "force-dynamic"

import { cache } from "react"
import type { Metadata } from "next"
import { executeQuery } from "@/lib/db"
import { Product } from "@/lib/types"
import { getSiteUrl } from "@/lib/site"
import { normalizeProductData } from "@/lib/image-url"
import { ProLandingClient } from "./pro-landing-client"

const FALLBACK_PRO_CAPCUT_PRODUCT: Product = {
  id: "298faa46-857d-429a-b01e-a2a50fa0877a",
  slug: "capcut-pro",
  title: "CapCut Pro – Lifetime Access (Windows & Android)",
  description:
    "Explore CapCut Pro access with premium editing features, AI tools, direct installation and lifetime access for Windows and Android.",
  price: 149,
  originalPrice: 999,
  category: "general",
  tags: ["CapCut Pro", "CapCut Windows", "CapCut Android", "No VPN"],
  imageUrl: "/images/pro/pro_features.webp",
  images: ["/images/pro/pro_features.webp"],
  videoUrl: "",
  proofImages: [
    "/images/capcut-pro/proof-wa-1.jpg",
    "/images/capcut-pro/proof-wa-2.jpg",
    "/products/1794910408954-user_feedback_.webp",
  ],
  downloadUrl: "",
  createdAt: new Date(),
  updatedAt: new Date(),
  isActive: true,
  salesCount: 4820,
  pageType: "landing",
  createdBy: "admin",
  enableDiscountPopup: false,
  discountPopupType: "percentage",
  discountPopupPercent: 50,
  discountPopupAmount: 0,
  discountPopupCoupon: "SAVE50",
  discountPopupTimerMinutes: 10,
  discountPopupDelaySeconds: 30,
  discountPopupHeadline: "",
  metaPixelId: "1004524488604833",
}

function tryParse(str: string) {
  try {
    return JSON.parse(str)
  } catch {
    return []
  }
}

const getCapcutProProduct = cache(async (): Promise<Product> => {
  try {
    const results = await executeQuery("SELECT * FROM products WHERE slug = ? LIMIT 1", ["capcut-pro"])
    if (!results || results.length === 0) return FALLBACK_PRO_CAPCUT_PRODUCT

    const row = results[0]
    const rawProduct: Product = {
      id: row.id,
      slug: row.slug || "capcut-pro",
      title: row.title || FALLBACK_PRO_CAPCUT_PRODUCT.title,
      description: row.description || FALLBACK_PRO_CAPCUT_PRODUCT.description,
      price: Number(row.price ?? FALLBACK_PRO_CAPCUT_PRODUCT.price),
      originalPrice: row.original_price ? Number(row.original_price) : FALLBACK_PRO_CAPCUT_PRODUCT.originalPrice,
      category: row.category || "general",
      tags: row.tags ? tryParse(row.tags) : FALLBACK_PRO_CAPCUT_PRODUCT.tags,
      imageUrl: row.image_url || FALLBACK_PRO_CAPCUT_PRODUCT.imageUrl,
      images: row.images ? tryParse(row.images) : [],
      videoUrl: row.video_url || "",
      proofImages: row.proof_images ? tryParse(row.proof_images) : [],
      downloadUrl: row.download_url || "",
      createdAt: new Date(row.created_at),
      updatedAt: new Date(row.updated_at),
      isActive: Boolean(row.is_active),
      salesCount: Number(row.sales_count || 0),
      pageType: row.page_type === "landing" ? "landing" : "shop",
      createdBy: row.created_by || "admin",
      enableDiscountPopup: Boolean(row.enable_discount_popup),
      discountPopupType: row.discount_popup_type || "percentage",
      discountPopupPercent: Number(row.discount_popup_percent ?? 50),
      discountPopupAmount: Number(row.discount_popup_amount ?? 0),
      discountPopupCoupon: row.discount_popup_coupon || "SAVE50",
      discountPopupTimerMinutes: Number(row.discount_popup_timer_minutes ?? 10),
      discountPopupDelaySeconds: Number(row.discount_popup_delay_seconds ?? 30),
      discountPopupHeadline: row.discount_popup_headline || "",
      metaPixelId: row.meta_pixel_id || FALLBACK_PRO_CAPCUT_PRODUCT.metaPixelId,
    }

    return normalizeProductData(rawProduct)
  } catch (err) {
    console.error("Failed to fetch capcut-pro for /pro page:", err)
    return FALLBACK_PRO_CAPCUT_PRODUCT
  }
})

export async function generateMetadata(): Promise<Metadata> {
  const siteUrl = getSiteUrl()
  const product = await getCapcutProProduct()

  return {
    title: "CapCut Pro Without VPN | Lifetime Access – GrabNext",
    description:
      "Explore CapCut Pro access with premium editing features, AI tools, direct installation and lifetime access for Windows and Android.",
    alternates: {
      canonical: `${siteUrl}/pro`,
    },
    openGraph: {
      title: "CapCut Pro Without VPN | Lifetime Access – GrabNext",
      description:
        "No VPN. No Login Required. All Pro features unlocked with lifetime access for Windows and Android.",
      url: `${siteUrl}/pro`,
      type: "website",
      siteName: "GrabNext",
      images: [
        {
          url: product.imageUrl.startsWith("http")
            ? product.imageUrl
            : `${siteUrl}/images/pro/pro_features.webp`,
          width: 1600,
          height: 900,
          alt: "CapCut Pro Lifetime Access - GrabNext",
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: "CapCut Pro Without VPN | Lifetime Access – GrabNext",
      description:
        "No VPN. No Login Required. Direct installation & lifetime access for Windows and Android.",
      images: ["/images/pro/pro_features.webp"],
    },
  }
}

export default async function ProLandingPage() {
  const product = await getCapcutProProduct()
  return <ProLandingClient initialProduct={product} />
}
