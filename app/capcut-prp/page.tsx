import { redirect } from 'next/navigation'

export const runtime = 'edge'

export default function CapcutPrpRedirectPage() {
  redirect('/capcut-pro')
}
