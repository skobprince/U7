# U7

U7 is a Ghanaian online marketplace where customers shop from local businesses. This early
version focuses on trust and clarity: prices in Ghana cedis (GH₵), delivery and pickup details on
every product, clear seller verification, and an easy way to call, WhatsApp or send an order
request to the seller.

U7 does **not** process payments. Customers choose Mobile Money, cash on delivery or pay at
pickup, and arrange payment directly with the seller.

## Features

**Customers**
- Home page with search, categories, featured products and a "Sell on U7" link
- Browse and search products; filter by category, seller region and verified sellers; sort by price or newest
- Product pages with photos, price, stock, delivery and pickup details, seller info, and call/WhatsApp buttons
- Cart with items from several sellers (one order request per seller)
- Checkout with name, phone (Ghana format), location, delivery or pickup, and payment choice
- Order confirmation with an order reference and next steps
- "My orders" page for signed-in customers
- Help page: ordering, payment, delivery, returns, safety, verification and contact

**Sellers**
- Sign up and sign in (email and password)
- Seller profile: business name, description, phone, WhatsApp, email, region, town and area
- Add, edit and remove listings: name, description, price in GH₵, category, up to 5 photos, stock status, delivery and pickup details
- Upload business documents (registration certificate, TIN, owner's ID; PDF or photo, private)
- Ask U7 to verify the business once a registration document is uploaded (the badge appears only after an admin approves)
- See incoming order requests and update their status

**Admins**
- Review sellers and open their business documents: approve, reject (with a note) or remove a verified badge
- Hide a listing (with a reason the seller can see) or show it again
- Admin pages return "not found" to everyone else, and the database rejects admin actions from non-admins

## Technology

- [Next.js 16](https://nextjs.org) (App Router, Server Actions), React 19, TypeScript
- Tailwind CSS 4
- [Supabase](https://supabase.com): Postgres, Auth, Storage and Row Level Security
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

These keys are safe in the browser because Row Level Security protects the data. **U7 does not
use the service role (secret) key.** Do not add it to this app.

Restart `npm run dev` after changing `.env.local`. `NEXT_PUBLIC_` values are built into the app,
so set them **before** running `npm run build`.

### 3. Create the database tables

Run the SQL files in `supabase/migrations/` **in order**:

1. `20261130000000_init_u7.sql`: tables, Row Level Security policies, grants, categories, and the ordering and admin functions
2. `20261130000100_storage.sql`: the public `product-images` bucket and upload rules
3. `20261201000000_harden_updated_at.sql`: a small security fix flagged by Supabase's security advisor
4. `20261205000000_seller_documents.sql`: private business documents for seller verification (table, private `seller-documents` bucket, and the rule that a business registration document is needed before asking for verification)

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
- **Orders** are created only through the `place_order()` database function. It takes prices, delivery fees and stock from the database (never from the browser), checks the Ghana phone number and delivery/payment choices, and creates one order per seller.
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
supabase/
  migrations/             Database schema, policies and functions
  seed.sql                Sample data (generated)
db-tests/                 Row Level Security tests for plain PostgreSQL
scripts/                  Seed generator and DB test runner
```

## Known limits of this early version

- No online payments. Payment is arranged between customer and seller.
- No delivery tracking or courier integration.
- Sample products have no photos and show a placeholder. Real sellers upload photos.
- Product search matches name and description only. Results are capped at 60 (no pagination yet).
- Support phone and email in `src/lib/constants.ts` are placeholders. Change them before launch.
- No email or SMS alerts to sellers about new orders yet. Sellers see orders on their dashboard.
