export const runtime = 'edge'
import { NextRequest, NextResponse } from 'next/server'
import { executeQuery } from '@/lib/db'
import { createDownloadToken } from '@/lib/session'
import { getOpenWAConfig } from '@/lib/openwa'

export const dynamic = 'force-dynamic'

export async function GET(
    request: NextRequest,
    { params }: { params: { paymentId: string } }
) {
    try {
        const { paymentId } = params

        // Query by paymentId (UTR) or order id - TAMPER PROTECTION: strictly allow only confirmed paid orders
        const results = await executeQuery(
            "SELECT * FROM orders WHERE (paymentId = ? OR id = ?) AND (status = 'paid' OR status = 'completed') LIMIT 1",
            [paymentId, paymentId]
        )

        if (!Array.isArray(results) || results.length === 0) {
            // Check if the order exists but payment confirmation is still in progress
            const pendingResults = (await executeQuery(
                "SELECT id, status, totalAmount, createdAt FROM orders WHERE (paymentId = ? OR id = ?) LIMIT 1",
                [paymentId, paymentId]
            )) as any[]

            if (Array.isArray(pendingResults) && pendingResults.length > 0) {
                return NextResponse.json({
                    id: pendingResults[0].id,
                    status: pendingResults[0].status,
                    pending: true,
                    message: "Payment verification in progress...",
                }, { status: 200 })
            }
            return NextResponse.json({ error: "Order not found or payment not completed" }, { status: 404 })
        }

        const o = results[0] as any
        const openwaConfig = await getOpenWAConfig()
        const order = {
            ...o,
            whatsappStatus: o.whatsappStatus || 'pending',
            whatsappSentAt: o.whatsappSentAt || null,
            businessWhatsapp: openwaConfig.businessWhatsapp,
            whatsappDeliveryEnabled: openwaConfig.enabled,
            items: o.items ? JSON.parse(o.items) : []
        }
        // Never leak internal error strings on public order lookup
        delete order.whatsappError
        delete order.whatsappMessageId

        // Fetch download URLs for each product in the order
        const productIds = order.items.map((item: any) => item.productId || item.id).filter(Boolean)
        if (productIds.length > 0) {
            const placeholders = productIds.map(() => '?').join(',')
            const products = await executeQuery(
                `SELECT id, downloadUrl FROM products WHERE id IN (${placeholders})`,
                productIds
            )

            if (Array.isArray(products)) {
                order.items = await Promise.all(order.items.map(async (item: any) => {
                    const pId = item.productId || item.id
                    const product = products.find((p: any) => p.id === pId)
                    const downloadUrl = product?.downloadUrl || item.downloadUrl || null
                    const assetTokens: Record<string, string> = {}

                    if (downloadUrl) {
                        try {
                            const parsedAssets = JSON.parse(downloadUrl)
                            if (Array.isArray(parsedAssets)) {
                                for (const asset of parsedAssets) {
                                    if (asset && asset.id && asset.id !== 'legacy') {
                                        assetTokens[asset.id] = await createDownloadToken({
                                            orderId: o.id,
                                            productId: pId,
                                            assetId: asset.id,
                                        })
                                    }
                                }
                            }
                        } catch {}
                    }

                    return { ...item, downloadUrl, assetTokens }
                }))
            }
        }

        return NextResponse.json(order)
    } catch (error: any) {
        console.error("[Order By Payment API Error]:", error)
        return NextResponse.json({ error: error.message || "Internal Server Error" }, { status: 500 })
    }
}
