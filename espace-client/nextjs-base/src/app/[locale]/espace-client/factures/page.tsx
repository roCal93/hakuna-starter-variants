import { redirect } from 'next/navigation'
import { getCurrentStrapiUser } from '@/lib/strapi-session-cookie'
import { formatPrice } from '@/lib/currency'

interface OrderLineItem {
  productName: string
}

interface OnlineOrder {
  documentId: string
  createdAt: string
  currency: string
  total: number
  lineItems?: OrderLineItem[]
}

interface StrapiList<T> {
  data: T[]
}

export default async function FacturesPage({
  params,
}: {
  params: Promise<{ locale: string }>
}) {
  const { locale } = await params
  const strapiUser = await getCurrentStrapiUser()
  if (!strapiUser) redirect(`/${locale}/espace-client/connexion`)

  const strapiUrl = process.env.NEXT_PUBLIC_STRAPI_URL
  const token = process.env.STRAPI_API_TOKEN
  if (!strapiUrl || !token) {
    throw new Error('Configuration Strapi manquante pour charger les factures')
  }

  const query =
    `${strapiUrl}/api/orders` +
    `?filters[$or][0][customer][id][$eq]=${strapiUser.id}` +
    `&filters[$or][1][customerEmail][$eqi]=${encodeURIComponent(strapiUser.email.trim().toLowerCase())}` +
    '&sort=createdAt:desc&populate[lineItems]=true'

  const response = await fetch(query, {
    headers: { Authorization: `Bearer ${token}` },
    cache: 'no-store',
  })
  if (!response.ok) {
    const details = await response.text()
    console.error(
      `[factures] Impossible de charger les commandes (${response.status}): ${details}`,
    )
    return (
      <div>
        <h1 className="text-3xl font-semibold text-neutral-900 dark:text-white">
          Mes factures
        </h1>
        <p className="mt-4 text-red-600" role="alert">
          Impossible de charger vos factures pour le moment. Réessayez plus
          tard.
        </p>
      </div>
    )
  }

  const json = (await response.json()) as StrapiList<OnlineOrder>
  const orders = json.data ?? []

  return (
    <div>
      <p className="font-[family-name:var(--font-geist-mono)] text-[15px] uppercase tracking-[0.18em] text-neutral-500">
        Espace client
      </p>
      <h1 className="mt-2 text-3xl font-semibold tracking-[0.01em] text-neutral-900 dark:text-white">
        Mes factures
      </h1>
      <p className="mt-2 text-sm text-neutral-500">
        Retrouvez et téléchargez les factures de vos commandes en ligne.
      </p>

      {orders.length === 0 ? (
        <div className="mt-12 text-center">
          <p className="text-neutral-500">Aucune facture pour le moment.</p>
        </div>
      ) : (
        <ul className="mt-8 space-y-4">
          {orders.map((order) => {
            const firstItem = order.lineItems?.[0]
            const otherCount = (order.lineItems?.length ?? 0) - 1

            return (
              <li
                key={order.documentId}
                className="flex items-center gap-4 border border-neutral-200 bg-white p-4 shadow-sm dark:border-neutral-700 dark:bg-neutral-900"
              >
                <div className="flex-1 min-w-0">
                  <p className="mb-2 truncate text-xl font-semibold text-neutral-900 dark:text-white">
                    {firstItem?.productName ?? 'Commande en ligne'}
                    {otherCount > 0 && (
                      <span className="ml-1.5 text-sm font-normal text-neutral-400">
                        +{otherCount} autre{otherCount > 1 ? 's' : ''}
                      </span>
                    )}
                  </p>
                  <p className="text-sm text-neutral-400">
                    {new Date(order.createdAt).toLocaleDateString('fr-FR', {
                      day: 'numeric',
                      month: 'long',
                      year: 'numeric',
                    })}
                  </p>
                  <p className="mt-1 font-[family-name:var(--font-geist-mono)] text-sm text-neutral-400">
                    #{order.documentId.slice(-8).toUpperCase()}
                  </p>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-2">
                  <p className="font-semibold text-lg text-neutral-900 dark:text-white">
                    {formatPrice(
                      Number(order.total) || 0,
                      order.currency.toUpperCase(),
                    )}
                  </p>
                  <a
                    href={`/api/invoice/${order.documentId}`}
                    className="font-[family-name:var(--font-geist-mono)] text-[11px] uppercase tracking-[0.1em] text-neutral-800 transition-colors hover:text-black dark:text-neutral-200 dark:hover:text-white"
                  >
                    ↓ Télécharger (PDF)
                  </a>
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
