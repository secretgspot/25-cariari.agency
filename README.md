# Cariari.Agency — Web Application

Real estate listing platform for Cariari / La Asunción de Heredia, Costa Rica. Built with SvelteKit 3, Svelte 5, Vite 8, MapLibre GL JS, and Supabase (Node.js 24.x, Vercel deployment target).

---

## 🚀 Tech Stack

- **Framework:** [SvelteKit](https://svelte.dev/docs/kit/introduction) 3 with [Svelte 5 Runes](https://svelte.dev/docs/svelte/overview)
- **Bundler / Runtime:** Vite 8, Node.js `24.x`
- **Backend / Database:** [Supabase](https://supabase.com/docs) (PostgreSQL, SSR Auth, Storage, server-side Admin client)
- **Maps:** [MapLibre GL JS](https://maplibre.org/maplibre-gl-js/docs/) (`MapLibre`, `MapStaticLibre`, `MapPicker`, `MapControls`)
- **Email:** Nodemailer (Gmail SMTP transport) for contact form & property inquiry alerts
- **QR Codes:** `@svelte-put/qr` (printable flyer & QR-only mode `?qr`)
- **Image Optimization:** CompressorJS (client-side image compression before upload via `imageUpload.js`)
- **Styling:** Open Props + Custom CSS design tokens
- **Testing:** Node built-in test runner (`node --test`)
- **Hosting:** Vercel target (`@sveltejs/adapter-auto`)

---

## 📦 Project Structure

```
cariari-agency/
├── src/
│   ├── routes/
│   │   ├── (app)/
│   │   │   ├── +page.svelte         # Home MapLibre explorer, Filters & Preview drawer/sheet
│   │   │   ├── properties/          # Infinite-scroll listings grid & add form
│   │   │   ├── [id]/                # Property gallery, specs, map, InquiryForm, edit & print (?qr)
│   │   │   ├── inquiries/           # Role-scoped Lead & Inquiry inbox (Admins, Agents, allowed Private)
│   │   │   ├── account/             # Non-admin Account Hub (/account) & Profile (/account/profile)
│   │   │   ├── admin/               # Admin Hub (/admin), Market Stats (/admin/stats),
│   │   │   │                        # Inquiries (/admin/inquiries), Users (/admin/users), Settings (/admin/settings)
│   │   │   └── about/               # Agency information & contact form
│   │   ├── (api)/api/properties/    # Public JSON REST API (list & single property)
│   │   ├── (auth)/                  # Magic-link OTP login (with private access enforcement) & logout
│   │   └── sitemap.xml/             # Dynamic SEO XML sitemap generator
│   ├── lib/
│   │   ├── admin/                   # AdminBreadcrumb & admin helpers
│   │   ├── auth/                    # TokenVerification OTP component
│   │   ├── buttons/                 # Button & LinkButton primitives
│   │   ├── inquiries/               # InquiriesManager UI & pure filtering/grouping/sorting helpers
│   │   ├── map/                     # MapLibre explorer, Marker, MapControls, MapPicker, MapStaticLibre
│   │   ├── property/                # PropertyGallery (desktop mosaic, mobile carousel, lightbox)
│   │   ├── server/                  # accessControl, inquiries, maintenance, siteSettings, supabaseAdmin
│   │   ├── stats/                   # marketStats calculation engine
│   │   ├── toasts/                  # Toast notification store & UI
│   │   ├── utils/                   # formatters, feedback, imageUpload, pagination, rateLimit, email, validators
│   │   ├── MaintenanceScreen.svelte # Branded 503 maintenance screen for non-admins
│   │   ├── Modal.svelte             # Reusable accessible modal dialog
│   │   └── Preview.svelte           # Map selection preview drawer / bottom sheet
│   ├── database.types.ts            # Generated Supabase TypeScript definitions
│   ├── env.js                       # Validated public & private environment variables
│   └── hooks.server.js              # Supabase SSR auth, per-request siteSettings, maintenance 503 gate
└── static/                          # Static assets, SVG icons, logos, manifest
```

---

## ⚙️ Environment Variables

Use Node.js `24.x` and create a `.env` file in `cariari-agency/` (do NOT commit to git):

```env
# Public Supabase Config
PUBLIC_SUPABASE_URL=https://<your-project-id>.supabase.co
PUBLIC_SUPABASE_ANON_KEY=<your-supabase-anon-key>

# Optional Public Overrides (can also be configured in /admin/settings)
PUBLIC_AD_SERVER_URL=
PUBLIC_GOOGLE_ANALYTICS_ID=

# Server Private Config
SUPABASE_SERVICE_ROLE_KEY=<your-supabase-service-role-key>
VITE_GOOGLE_EMAIL=<your-gmail-address>
VITE_GOOGLE_EMAIL_PASSWORD=<your-gmail-app-password>
DEFAULT_AGENT_EMAIL=<fallback-agency-email>
```

---

## 🛠 Development & Build Commands

```bash
# Install dependencies
npm install

# Start local dev server
npm run dev

# Start dev server accessible on local network (mobile testing)
npm run dev:host

# Run unit tests (Node test runner)
npm test

# Production build
npm run build

# Preview production build locally
npm run preview
```

`package-lock.json` is checked in so installs use the same dependency tree. The local production build succeeds, though `adapter-auto` only resolves the deployment adapter inside the Vercel build environment.

---

## 📡 Public REST API

The public API is read-only and does not require an API key. Successful responses use a JSON envelope:

- `{"status": "success", "data": ...}`

Errors use `{"status": "error", "error": {"code": "...", "message": "..."}}` and an appropriate HTTP status.

### 1. List Properties

`GET /api/properties`

Returns a page of property records from the public `properties_preview` view. Supported query parameters:

- `property_for` (`Sale` or `Rent`): Match a listing type.
- `price_max` (number): Maximum sale price; properties with a zero price are excluded.
- `rent_max` (number): Maximum rent; properties with a zero rent are excluded.
- `beds_min`, `baths_min` (number): Minimum bedroom/bathroom count; zero values are excluded.
- `lot_size_min` (number): Minimum lot size in m²; zero values are excluded.
- `building_size_min`, `building_size_max` (number): Minimum and maximum building size in m². A zero size is excluded when using the minimum.
- `year_built_min`, `year_built_max` (number): Minimum and maximum construction year. A zero year is excluded when using the minimum.
- `land_use` (string): Case-insensitive partial match.
- `mls` (string): Case-insensitive partial match, e.g. `CR-003` (legacy alias `msl` also supported).
- `contact_phone`, `contact_realtor`, `contact_email` (string): Case-insensitive partial matches.
- `sort` (`price`, `created_at`, or `updated_at`) and `order` (`asc` or `desc`): Apply a sort when both are supplied. Without both, results default to `created_at` descending, then `updated_at` descending; ties are ordered by `id` descending.
- `page` (positive integer, default `1`): One-based results page.
- `limit` (positive integer, default `50`, maximum `100`): Results per page.

Numeric filter values must be finite non-negative decimal numbers; year filters must be safe integers. `building_size_min` cannot exceed `building_size_max`, and `year_built_min` cannot exceed `year_built_max`. `property_for` accepts only `Sale` or `Rent` (case-insensitive). Text filters must contain 1–200 characters after trimming and cannot contain control characters. Each filter parameter may be supplied only once.

Invalid filter values return HTTP `400` with code `INVALID_FILTER`. Pagination values must be valid positive integers, and `limit` cannot exceed 100; invalid pagination returns HTTP `400` with code `INVALID_PAGINATION`. Invalid sort/order values return HTTP `400` with code `INVALID_SORT` when both parameters are supplied.

Example: `GET /api/properties?property_for=Sale&beds_min=3&page=1&limit=24`

Successful list responses preserve the `data` array and include pagination metadata:

```json
{
  "status": "success",
  "data": [],
  "pagination": { "page": 1, "limit": 50, "total": 0, "totalPages": 0 }
}
```

Database failures return HTTP `500` with code `DATABASE_ERROR`. When `maintenance_mode` is enabled in `/admin/settings`, public API requests return HTTP `503` for non-admin callers.

### 2. Get Single Property

`GET /api/properties/{id}`

Returns one property from `properties_preview`, identified by its UUID or MSL value (e.g. `CR-003`):

```json
{
  "status": "success",
  "data": {}
}
```

An identifier that is neither a UUID nor an MSL in the `CR-<digits>` format returns HTTP `404` with code `INVALID_ID`. A valid-format identifier with no matching property returns HTTP `404` with code `NOT_FOUND`.

The public API supports `GET` only. Property creation, editing, delisting, and deletion happen through authenticated website workflows.

---

## 📄 Core User, Agent & Admin Workflows

1. **Map-First Browse & Infinite Grid:** Interactive MapLibre map on `/` with instant Sale/Rent/Price/Search filters and responsive `Preview` drawer/sheet; `/properties` provides infinite-scroll cards (24 per batch) with filter sync.
2. **Field-First Listing Flow & Account Hub:** Agents (and Private users when enabled) access their Account Hub at `/account` (with Profile & Contact at `/account/profile` and scoped Leads at `/inquiries`), compress/upload photos, capture GPS coordinates, reserve an MLS, and publish or edit listings (`/properties/add`, `/[id]/edit`).
3. **Printable Flyers with QR Codes:** `/[id]/print` renders owner + QR sheets, while `/[id]/print?qr` renders the standalone public QR flyer.
4. **Role-Scoped Lead & Inquiry Management:**
   - Public `InquiryForm` on `/[id]` saves inquiries to `public.inquiries` (with honeypot + rate limiting) and routes email alerts per `site_settings.forward_inquiries_to_realtor`.
   - **Admins** manage all inquiries across the agency at `/admin/inquiries` (with `/admin/stats` status and Top-5 listing drill-downs).
   - **Agents** and **allowed Private users** manage (`New` / `In Progress` / `Closed` and delete) only inquiries belonging to their own listings (`properties.user_id === user.id`) at `/inquiries`.
5. **Admin Console (`/admin`):**
   - **Market Intelligence (`/admin/stats`):** Inventory, $/m², Days on Market velocity, price tiers, bedroom breakdown, and buyer demand funnel.
   - **User Management (`/admin/users`):** Create/edit/suspend/delete Agent, Admin, and Private accounts with automatic property reassignment to Admin on deletion, plus owner reassignment in `/[id]/edit`.
   - **Site & Platform Controls (`/admin/settings`):** Dynamic agency branding/contact fields (`site_settings`), lead forwarding toggle, **Allow Private / Anon Login & Posting** (`enable_registration`), and **Maintenance Mode** (`maintenance_mode`, returning `503` + branded screen for non-admins while keeping `/login`, `/logout`, and Admins active).
