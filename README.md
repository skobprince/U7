# U7

U7 is a Ghanaian online marketplace where customers shop from local businesses. This early
version focuses on trust and clarity: prices in Ghana cedis (GH₵), delivery and pickup details on
every product, clear seller verification, and an easy way to call, WhatsApp or send an order
request to the seller.

Customers **pay inside U7** with Mobile Money or a card (through [Paystack](https://paystack.com)).
U7 holds the money in escrow and pays the seller only after the customer confirms they received
the order, or 3 days after delivery if no problem is reported.

## Features

**Customers**
- Home page with search, categories, featured products and a "Sell on U7" link
- Browse and search products; filter by category, seller region and verified sellers; sort by price or newest
- Product pages with photos, price, stock, delivery and pickup details, seller info, and call/WhatsApp buttons
- Size and colour buttons when the seller offers them (no typing); each size and colour is its own cart line
- VAT shown for VAT-registered sellers: "Includes VAT, NHIL and GETFund (20%)" on the product page, cart, checkout and orders (with a breakdown and the seller's VAT number)
- Cart with items from several sellers (one order request per seller)
- Checkout (signed in) with name, phone (Ghana format), location, and delivery or pickup, then secure payment on Paystack (MoMo or card)
- Payment confirmation with order references and next steps
- "I received my order" (releases the money to the seller) and "Report a problem" (keeps it on hold for U7 to review)
- Returns: when the seller asks for the item back, see where to send it, record how it was sent (courier, waybill, photo), and get refunded when the seller confirms
- Order tracking: progress steps, courier and waybill details, expected date, call-the-rider button, parcel photo, a timeline of updates, and a private 4-digit delivery code to give the rider only on handover
- "My orders" page for signed-in customers
- Help page: ordering, payment, delivery, returns, safety, verification and contact

**Sellers**
- Sign up and sign in (email and password), "Forgot password?" reset by email, and "Change password" on the account page
- Seller profile: business name, description, phone, WhatsApp, email, region, town and area, and VAT registration (VAT number)
- Add, edit and remove listings: name, description, price in GH₵, category, sizes and colours (with quick-fill presets), up to 5 photos, stock status, delivery and pickup details
- Upload business documents (registration certificate, TIN, owner's ID; PDF or photo, private)
- Ask U7 to verify the business once a registration document is uploaded (the badge appears only after an admin approves)
- Respond to problem reports: agree and refund the buyer, or ask for the item back (return address and instructions), then confirm the return (refunds the buyer) or report that it did not arrive
- See paid orders: confirm, pack, send (courier, rider phone or waybill, pickup point, expected date, photo), post updates, mark delivered with the buyer's delivery code, or cancel and refund before sending
- Add a Mobile Money payout account; see what they will receive after the payment fee

**Admins**
- Review sellers and open their business documents: approve, reject (with a note) or remove a verified badge
- Hide a listing (with a reason the seller can see) or show it again
- Payments tab: orders paid but not sent after 3 days, money on hold, problem reports (pay the seller or refund the customer), and payouts or refunds that need a retry
- Admin pages return "not found" to everyone else, and the database rejects admin actions from non-admins

## Technology

- [Next.js 16](https://nextjs.org) (App Router, Server Actions), React 19, TypeScript
- Tailwind CSS 4
- [Supabase](https://supabase.com): Postgres, Auth, Storage and Row Level Security
- [Paystack](https://paystack.com): payments (MoMo and cards), refunds and payouts to sellers' MoMo wallets
- Hosted on [Cloudflare Workers](https://workers.cloudflare.com) with the OpenNext adapter: https://u7.skobprince.workers.dev

## Run it locally in demo mode (no database)

You need Node.js 20.9 or newer. (Only `npm run db:seed` needs Node.js 22.18 or newer.)

```bash
npm install
```

```bash
npm run dev
```

Open http://localhost:3000. Without Supabase settings, U7 runs in **demo mode**: it shows the
sample products from `src/lib/sample-data.ts`, checkout works but nothing is saved, and sign-in,
seller tools and admin pages explain that a database is needed.

## Connect Supabase

### 1. Create a project

Create a free project at https://supabase.com/dashboard.

### 2. Set the environment variables

```bash
cp .env.example .env.local
```

Fill in the values from **Project Settings → API** (or the **Connect** button):

| Variable | Required | What it is |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Yes | Your project URL, e.g. `https://abcd.supabase.co` |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Yes | The publishable key (`sb_publishable_…`). On older projects, use the **anon** key. (`NEXT_PUBLIC_SUPABASE_ANON_KEY` is also accepted.) |
| `NEXT_PUBLIC_SITE_URL` | No | Public site address, used in confirmation emails if the request has no `Origin` header |

These keys are safe in the browser because Row Level Security protects the data. Never put a
secret key in a `NEXT_PUBLIC_` variable. The Supabase secret key is only needed for payments (see
below) and is set as a server-only secret.

Restart `npm run dev` after changing `.env.local`. `NEXT_PUBLIC_` values are built into the app,
so set them **before** running `npm run build`.

### 3. Create the database tables

Run the SQL files in `supabase/migrations/` **in order**:

1. `20261130000000_init_u7.sql`: tables, Row Level Security policies, grants, categories, and the ordering and admin functions
2. `20261130000100_storage.sql`: the public `product-images` bucket and upload rules
3. `20261201000000_harden_updated_at.sql`: a small security fix flagged by Supabase's security advisor
4. `20261205000000_seller_documents.sql`: private business documents for seller verification (table, private `seller-documents` bucket, and the rule that a business registration document is needed before asking for verification)
5. `20261206000000_escrow_payments.sql`: in-app escrow payments (payments table, escrow and payout fields on orders, seller payout accounts, and the checkout, release, dispute, refund and payout functions). It also switches off the old pay-the-seller checkout.
6. `20261207000000_product_options.sql`: sizes and colours on products. Customers pick them on the product page, they are saved on each order item, and checkout rejects a missing or unknown choice.
7. `20261208000000_vat.sql`: Ghana VAT. Sellers say if they are VAT-registered (with their VAT number); their prices are VAT-inclusive at 20% (VAT 15% + NHIL 2.5% + GETFund 2.5%, VAT Act 2025 (Act 1151)), and each order saves the VAT it contains.
8. `20261212000000_tracking.sql`: parcel tracking: a timeline of every order change, courier details (own rider, Yango, Bolt, STC, VIP, Ghana Post…), waybill numbers, a private bucket for parcel photos, and a 4-digit delivery code the seller must enter to mark an order delivered.
9. `20261215000000_refund_tracking.sql`: follows each refund until Paystack confirms the money is back with the buyer (or reports a failure), with timeline events.
10. `20261216000000_returns.sql`: returns. After a problem report the seller can refund straight away or ask for the item back; the buyer records how they sent it; the buyer is refunded when the seller confirms receipt, and admins decide if the return goes wrong.

You can paste each file into the Supabase **SQL Editor** and click **Run**. Or, with the
[Supabase CLI](https://supabase.com/docs/guides/cli):

```bash
npx supabase link --project-ref YOUR_PROJECT_REF
```

```bash
npx supabase db push
```

### 4. Add the sample data (optional)

Run `supabase/seed.sql` in the SQL Editor to add 7 sample sellers and 25 products. Sample
sellers have no login, and their phone numbers are placeholders. The seed file is generated
from `src/lib/sample-data.ts`. If you change the sample data, regenerate it:

```bash
npm run db:seed
```

### 5. Configure sign-in

In **Authentication → URL Configuration**:
- **Site URL**: `http://localhost:3000` (your real domain in production)
- **Redirect URLs**: add `http://localhost:3000/auth/callback` (and `https://YOUR-DOMAIN/auth/callback`)

Email confirmation is on by default. New users get a link that brings them back through
`/auth/callback`. Supabase's built-in email service is heavily rate-limited, so set up custom SMTP
(**Authentication → Emails**) before launch. For quick local testing you can turn off **Confirm
email** under **Authentication → Sign In / Providers → Email**.

### 6. Make yourself an admin

Sign up in the app, then run this in the SQL Editor (use your email):

```sql
update public.profiles
set role = 'admin'
where id = (select id from auth.users where email = 'you@example.com');
```

Sign out and in again. "Admin" now appears in your account menu, and `/admin` opens.

## Set up payments (Paystack escrow)

Without these secrets, the shop works but checkout says "Payments are not available yet".

### 1. Paystack

1. Create an account at https://paystack.com (choose Ghana). Test mode works straight away. Live
   payments need your business verified by Paystack.
2. **Settings → API Keys & Webhooks**: copy the **Secret key** (`sk_test_…` for testing).
3. On the same page, set **Webhook URL** to `https://YOUR-DOMAIN/api/paystack/webhook`.
4. **Settings → Preferences → Transfers**: turn off **OTP for transfers**, so U7 can pay sellers
   automatically. Seller payouts come from your Paystack balance.

### 2. Supabase secret key

**Project Settings → API Keys → Secret keys**: create one (`sb_secret_…`). The server uses it only
for payment steps that have no signed-in user (webhooks and the scheduled job), and to save
sellers' payout details after Paystack checks them.

### 3. Add the secrets

In Cloudflare: open the Worker → **Settings → Variables and secrets** (the runtime section, not
Build) → **Add** → type **Secret**:

| Name | Value |
| --- | --- |
| `PAYSTACK_SECRET_KEY` | `sk_test_…` or `sk_live_…` |
| `SUPABASE_SECRET_KEY` | `sb_secret_…` |
| `CRON_SECRET` | any long random string |

For local development, put the same names in `.env.local`. **Never** prefix them with
`NEXT_PUBLIC_`, and never commit them.

### How the money moves

1. Checkout creates one Paystack payment for the cart and one order per seller ("Not paid").
2. Paystack confirms the payment (callback page and webhook). The server checks the amount with
   Paystack, then every order is **held**. Sellers only see orders once they are paid.
3. The seller confirms and marks the order delivered.
4. The customer taps **I received my order**, or 3 days pass after delivery with no problem report:
   the order is **released** and the seller is paid to their MoMo wallet, minus their share of the
   Paystack fee.
5. If the customer reports a problem, the money stays on hold until an admin pays the seller or
   refunds the customer. If the seller cancels a paid order, the customer is refunded in full.
6. A refund is first **sent** to Paystack, then **completed** when Paystack confirms the money is back on the buyer's card or MoMo wallet
   (refund webhooks, and a check every 10 minutes for missed ones). The buyer is emailed at both steps. If Paystack reports a
   failure, the order returns to the admin Payments tab to retry.

A Cloudflare cron trigger (every 10 minutes, see `worker.ts` and `wrangler.jsonc`) releases orders
after 3 days, cancels orders not paid within 2 hours, catches missed webhooks, and retries failed
payouts and refunds.

Holding customers' money for other businesses may need approval from the Bank of Ghana or a
licensed partner. Get legal advice before taking live payments.

## Order emails

U7 emails:
- the **seller** when an order is paid (items, sizes and colours, buyer's phone and area, what they will receive);
- the **buyer** when the order is sent or ready for pickup (courier, waybill, where to collect, expected date);
- the **buyer** when the seller marks it delivered with the delivery code (with the 3-day reminder to confirm or report a problem);
- the **buyer** when a refund is sent, and again when Paystack confirms it is complete (with the refund reference).

Emails are sent once per event and never block an order: if email is not set up or a send fails, the order carries on.

To turn them on, create a free [Brevo](https://www.brevo.com) account, verify a sender (your Gmail works), create an API key
(**SMTP & API → API keys**), and add these Cloudflare **runtime secrets**:

| Name | Value |
| --- | --- |
| `BREVO_API_KEY` | your Brevo API key |
| `EMAIL_FROM` | `U7 <your-verified-sender@gmail.com>` |

(Or use `RESEND_API_KEY` with Resend if you own a domain.) Emails also need `SUPABASE_SECRET_KEY` (see payments) to look up login emails.

The same Brevo account can send Supabase's sign-up and password-reset emails, which removes Supabase's few-emails-per-hour limit:
Supabase **Authentication → Emails → SMTP Settings**: host `smtp-relay.brevo.com`, port `587`, your Brevo SMTP login and SMTP key.

## Host on Cloudflare Workers

U7 runs on [Cloudflare Workers](https://developers.cloudflare.com/workers/) through the
[OpenNext Cloudflare adapter](https://opennext.js.org/cloudflare). Supabase stays the database.
The settings are in `wrangler.jsonc` (Worker name `u7`) and `open-next.config.ts`.

`NEXT_PUBLIC_` values are built into the app, so they must be available **when you build**.

### Option A: deploy from your computer

1. Make sure `.env.local` has your Supabase values (see above).
2. Log in to Cloudflare (this opens your browser once):

   ```bash
   npx wrangler login
   ```

3. Build and deploy:

   ```bash
   npm run deploy
   ```

   Wrangler prints your address, e.g. `https://u7.YOUR-SUBDOMAIN.workers.dev`.

To try the Workers version locally first, run `npm run preview` and open http://localhost:8787.

### Option B: deploy automatically from GitHub (Workers Builds)

1. In the Cloudflare dashboard, go to **Workers & Pages → Create → Import a repository** and pick
   this repository and branch.
2. Build command: `npx opennextjs-cloudflare build`. Deploy command: `npx opennextjs-cloudflare deploy`.
3. Under **Build variables**, add `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
   and `NEXT_PUBLIC_SITE_URL` (your Workers or custom domain address).

Every push to the branch then deploys a new version.

### After the first deploy

- In Supabase **Authentication → URL Configuration**, set **Site URL** to your live address and
  add `https://YOUR-DOMAIN/auth/callback` to **Redirect URLs**. Otherwise sign-up confirmation
  links point to localhost.
- To use your own domain, open the Worker in the Cloudflare dashboard and go to **Settings →
  Domains & Routes → Add → Custom domain**.

Notes: Next.js `proxy.ts` (session refresh) runs on Workers' Node.js compatibility layer, which
OpenNext marks as experimental. It worked in testing. Image resizing uses the Cloudflare Images
binding (`IMAGES`).

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the development server |
| `npm run build` | Build for production |
| `npm start` | Run the production build |
| `npm run lint` | ESLint |
| `npm run typecheck` | TypeScript check |
| `npm run check` | Lint and type-check |
| `npm run preview` | Build for Cloudflare and run it locally in the Workers runtime |
| `npm run deploy` | Build for Cloudflare and deploy to Workers |
| `npm run cf-typegen` | Generate types for the Cloudflare bindings |
| `npm run db:seed` | Regenerate `supabase/seed.sql` from the sample data |
| `scripts/test-db.sh` | Run the migrations and the Row Level Security tests on a local PostgreSQL server (uses `PGHOST`, `PGPORT`, `PGUSER`) |

## How the data is protected

- **Row Level Security** is on for every table.
  - Anyone can read categories, seller profiles and visible products.
  - Sellers can create and change only their own profile and products.
  - Customers can read only their own orders; sellers can read and update only orders sent to their shop.
- **Column grants** stop sellers from changing protected fields even on their own rows: verification status, "featured", "hidden", and order totals. Users cannot change their own role.
- **Orders** are created only through the `start_checkout()` database function. It takes prices, delivery fees and stock from the database (never from the browser), checks the Ghana phone number and delivery choice, and creates one order per seller.
- **Payments**: an order is marked paid only after the server asks Paystack and the amount matches exactly. Webhooks are checked with Paystack's signature and then re-checked with Paystack. The functions that hold, release, refund and pay out money can only be called by the server with the Supabase secret key. Customers can only confirm or dispute their own orders; sellers can only confirm, deliver or cancel their own paid orders; only admins can resolve disputes.
- **Payout accounts** are written only by the server after Paystack accepts the Mobile Money details, so a seller cannot point payouts somewhere unchecked.
- **Admin actions** (`admin_review_seller`, `admin_set_product_hidden`) check `is_admin()` inside the database. The app also checks in each page and Server Action.
- **Photos** upload to Supabase Storage. Users can write only to their own folder (`product-images/<user id>/`), and the app accepts only photo links from that folder.
- **Business documents** are in a private bucket. Only the seller who uploaded them and admins can read them, through links that expire after 10 minutes. They cannot be deleted while a review is pending or after approval.
- `db-tests/rls.test.sql` checks these rules as an anonymous visitor, a customer, two sellers and an admin.

## Project structure

```
src/
  app/                    Pages, layouts and Server Actions (App Router)
    products/             Browse, search and product details
    sellers/[id]/         Seller shop page
    cart/, checkout/      Cart and order request flow
    account/              Customer orders and details
    seller/               Seller dashboard, profile and listing forms
    admin/                Admin review (sellers and listings)
    sign-in/, sign-up/, auth/callback/
    help/, sell/          Help, returns, safety; seller sign-up page
  components/             Shared UI (header, product cards, forms, cart)
  lib/
    data/                 Database queries (with demo-mode fallback)
    supabase/             Supabase clients for browser, server and proxy
    auth.ts               Current user and access checks
    validation.ts         Form validation shared by browser and server
    cart.ts               Cart totals and delivery fee rules
    sample-data.ts        Sample sellers and products
  proxy.ts                Refreshes the login session on each request
  lib/payments/           Paystack client and escrow steps (server only)
worker.ts                 Cloudflare Worker entry (app + scheduled escrow jobs)
supabase/
  migrations/             Database schema, policies and functions
  seed.sql                Sample data (generated)
db-tests/                 Row Level Security tests for plain PostgreSQL
scripts/                  Seed generator and DB test runner
```

## Known limits of this early version

- Seller payouts go to Mobile Money only (no bank accounts yet).
- VAT: U7 shows the VAT inside VAT-registered sellers' prices but does not issue GRA e-invoices or file VAT returns; each seller accounts for their own VAT. The rates are in `src/lib/vat.ts` and the `set_order_vat()` database function. Update both if the law changes.
- U7 takes no commission. The Paystack fee is deducted from the seller's payout. On refunds, Paystack does not return its fee, so U7 bears it.
- No delivery tracking or courier integration.
- Sample products have no photos and show a placeholder. Real sellers upload photos.
- Product search matches name and description only. Results are capped at 60 (no pagination yet).
- Support phone and email in `src/lib/constants.ts` are placeholders. Change them before launch.
- Password reset emails use Supabase's built-in email service, which sends only a few emails per hour. Set up custom SMTP before launch.
