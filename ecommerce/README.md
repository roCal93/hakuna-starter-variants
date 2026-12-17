# Variant E-commerce

Overlay e-commerce à appliquer par-dessus `hakuna-mataweb-starter` pour créer une boutique en ligne avec Stripe Checkout.

## Prérequis pour le claim produit

Le flow d'activation / claim produit suppose un espace client authentifié.
Appliquez aussi l'overlay `hakuna-starter-variants/espace-client` si vous voulez activer ces routes en production.

## Ce que ce variant ajoute

### Strapi (`strapi-base/`)
| Content-type | Description |
|---|---|
| `product` | Produit (nom, slug, prix, stock, images, catégorie, i18n) |
| `product-category` | Catégorie de produits (i18n) |
| `order` | Commande liée au compte client quand l'email Stripe correspond à un compte, avec numéro et URL de suivi |
| `product-record` | Dossier produit avec propriétaire principal et comptes partagés |

**Composants partagés Strapi (`src/components/shop/`) :**
- `order-line-item` — ligne d'article dans une commande
- `shipping-address` — adresse de livraison

### Next.js (`nextjs-base/`)

**Pages :**
- `[locale]/boutique` — listing produits avec filtres catégories
- `[locale]/boutique/[slug]` — fiche produit
- `[locale]/panier` — page panier
- `[locale]/checkout/success` — confirmation de commande
- `[locale]/checkout/cancel` — paiement annulé
- `[locale]/activation` — entrée courte d'activation produit
- `[locale]/espace-client/activation` — page d'activation produit
- `[locale]/espace-client/claim` — fallback de saisie code
- `[locale]/espace-client/factures` — factures des commandes en ligne (avec l'overlay `espace-client`)

**API routes :**
- `POST /api/checkout/session` — crée une Stripe Checkout Session
- `POST /api/webhooks/stripe` — webhook Stripe → crée l'ordre dans Strapi
- `POST /api/product-claim` — associe un dossier produit au compte client
- `GET /api/product-claim/link` — génère lien + code d'activation

Le checkout vérifie le cookie de session Strapi côté serveur. Si l'acheteur est
connecté, son identifiant est transmis dans les métadonnées Stripe puis lié à
l'ordre; les achats invités sont associés par email lorsqu'un compte correspond.
Les écrans de compte gardent le filtre email en secours pour les commandes
anciennes. Le webhook déduplique les commandes via l'identifiant de session
Stripe persisté dans Strapi, sans bloquer les nouvelles tentatives après un
échec de traitement.

Un claim QR n'écrase pas le propriétaire principal d'un dossier déjà attribué :
il ajoute le compte connecté à `sharedOwners`. Si le dossier n'a pas encore de
propriétaire, le premier claim devient propriétaire principal.

**Composants cart :**
- `CartContext` — état global du panier (React Context + useReducer + localStorage)
- `CartDrawer` — sidebar panier
- `CartButton` — icône header avec badge

**Lib :**
- `lib/stripe.ts` — init SDK Stripe serveur
- `lib/cart-storage.ts` — helpers localStorage
- `lib/currency.ts` — `formatPrice()`, `toCents()`
- `lib/webhook-validation.ts` — validation signature webhook

**i18n :** routage `[locale]` via `next-intl` (FR + EN), fichiers de traduction dans `messages/`

## Dépendances supplémentaires à installer

```bash
# Dans nextjs-base
pnpm add stripe @stripe/stripe-js next-intl
```

## Mise en route

### 1. Strapi

```bash
cd strapi-base && pnpm develop
```

Configurer les permissions publiques dans **Settings → Users & Permissions → Public** :
- `product` : `find`, `findOne`
- `product-category` : `find`, `findOne`

Si vous activez le flow claim produit, configurer aussi dans **Authenticated** :
- `product-record` : `find`, `findOne`

Créer un token API **read-only** et un token **full-access** (pour le webhook).

Pour communiquer le suivi au client, renseigner **Numéro de suivi** et **URL de
suivi** dans la commande Strapi. Le numéro devient un lien dans le détail de
commande de l'espace client.

Ordre recommandé des overlays pour le claim produit :
1. `espace-client`
2. `ecommerce`

### 2. Next.js

Les variables d'environnement sont déclarées dans `feature.json` (section `env`).
La CLI agrège ces déclarations et génère le `.env.example` final, puis initialise
`.env.local`. Renseigner notamment :
- `STRAPI_API_TOKEN` — token read-only Strapi
- `STRAPI_WRITE_API_TOKEN` — token full-access Strapi
- `STRIPE_SECRET_KEY` / `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` — dashboard Stripe (mode test)
- `STRIPE_WEBHOOK_SECRET` — voir ci-dessous

Dans Strapi (`strapi-base/.env`), pour les emails transactionnels de commande :
- `RESEND_API_KEY`
- `ORDER_EMAIL_FROM`
- `ORDER_SELLER_EMAIL` (email vendeur destinataire des nouvelles ventes; fallback `ADMIN_EMAIL`)
- `ORDER_EMAIL_TEST_RECIPIENT` (optionnel, utile en test avec `onboarding@resend.dev`)

Pour le flow claim/activation produit :
- `CLAIM_ASSIGN_SECRET`
- `ADMIN_EMAIL`

Dans Next.js (`nextjs-base/.env.local`) :
- `PRODUCT_CLAIM_CODE_SECRET` (ou fallback `AUTH_SECRET`)
- `CLAIM_QR_BASE_URL` (optionnel, fallback `NEXT_PUBLIC_SITE_URL`)
- `CLAIM_ASSIGN_SECRET` (doit matcher Strapi)

### 3. Webhook Stripe en développement

```bash
# Installer la Stripe CLI si besoin
brew install stripe/stripe-cli/stripe

# Login
stripe login

# Écouter et forwarder vers Next.js
stripe listen --forward-to localhost:3000/api/webhooks/stripe
```

Copier le `whsec_...` affiché dans `STRIPE_WEBHOOK_SECRET`.

### 4. Tester un paiement

1. Ajouter un produit dans Strapi
2. Aller sur `/boutique`
3. Ajouter au panier → checkout
4. Carte test : `4242 4242 4242 4242` (n'importe quelle date future, CVC 3 chiffres)
5. Vérifier que la commande apparaît dans Strapi admin avec `status: paid`

## Architecture de décision

| Choix | Raison |
|---|---|
| **Stripe Checkout hosted** | Aucun scope PCI, robuste, supporte Apple Pay/Google Pay d'office |
| **Cart localStorage** | Pas de session serveur, persistant entre visites, fonctionne sans compte |
| **Comptes optionnels** | Checkout invité conservé; l'overlay `espace-client` active l'association aux comptes |
| **Orders dans Strapi + Stripe** | Reporting interne Strapi + réconciliation Stripe dashboard |
| **next-intl** | Standard App Router, routing `[locale]`, messages typés |
