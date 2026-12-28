# Cariari Agency — Technical Status

> **Reviewed:** 2026-12-25
> **Evidence:** Repository source, local production build (`vite build`), Node unit test suite (50/50 passing across 14 suites), `svelte-autofixer`, live Supabase `site_settings` & `anon` RLS audit, unauthenticated `vite preview` `/about` SSR check, read-only inspection of schema backups, and prior local/Vercel deployment verification.
> **Not verified in this pass:** Restore of schema/data dumps to a separate Supabase project; live mobile/browser E2E pass after the latest white-label `site_settings`, `/account`, `/about` social links, `/admin/inquiries`, and `maintenance_mode` additions; MCP server inspector runtime check against updated `cariari-agency-mcp`.

## Current implementation

| Area | Source-level status |
|---|---|
| Property browsing | MapLibre GL JS map (`MapLibre.svelte`, `MapControls.svelte`), `Filters`, `Preview` drawer/sheet, infinite-scroll `/properties`, detail view (`PropertyGallery.svelte`, `MapStaticLibre.svelte`), and print / QR-only (`?qr`) views are implemented. |
| Listing management | Authenticated add/edit flows, CompressorJS image uploads, GPS capture, atomic MSL reservation (`reserve_property_msl`), and Admin owner reassignment are implemented. |
| Inquiries & Lead Pipeline | Public `InquiryForm` with honeypot, rate limiting, and dynamic email routing (`forward_inquiries_to_realtor`). Role-scoped inquiry management is implemented at `/admin/inquiries` (Admins) and `/inquiries` (Agents & allowed Private owners, strictly scoped to `user_id`), with `/admin/stats` and `/[id]` drill-downs. |
| Admin Console | `/admin` hub, `/admin/stats` market intelligence, `/admin/inquiries`, `/admin/users` (create/edit/suspend/delete with property reassignment), and `/admin/settings` (`site_settings` including `site_url`, `google_analytics_id`, `ads_enabled`/`ad_server_url`, configurable map center & optional bounds, `enable_registration`, `maintenance_mode`). |
| Authentication & Profile | Supabase SSR magic-link OTP authentication (`TokenVerification.svelte`), self-service `/account` profile editor (Name, Phone, Email), Exclusive Agency Mode (`enable_registration = false`), and `maintenance_mode` HTTP `503` gating (exempting `/login`, `/logout`, and Admins). |
| API and SEO | Read-only `/api/properties` REST API (accepting `mls` and legacy `msl` alias, input validation & pagination), dynamic Schema.org JSON-LD in root `+layout.svelte`, and dynamic `/sitemap.xml` (filtering `is_active = true` listings) are implemented. |
| Tests and deployment | Node built-in test runner (`npm test`: 50 tests across 14 suites) runs locally; Vercel builds the app on deployment. |

## Performance measurements (2026-11-05 baseline)

Measured on 2026-11-05 against `https://25-cariari-agency.vercel.app/` in Chromium at 1609 × 909 desktop viewport without throttling (single lab run, predating recent admin/inquiry additions):

| Route | TTFB | FCP | LCP | CLS | HTML response |
|---|---:|---:|---:|---:|---:|
| `/` (first browser load) | 2,350 ms | 2,812 ms | 2,812 ms | 0.0000 | 21,195 encoded bytes |
| `/properties` | 224 ms | 388 ms | 804 ms | 0.0000 | 172,023 encoded bytes |

The MapLibre client chunk measures `1,029.18 kB` (`273.62 kB` gzip) in current Vite 8 builds.

## Remaining priorities

1. Run a live browser/mobile E2E pass covering `/admin`, `/admin/stats` → `/admin/inquiries` drill-downs, `/inquiries` for Agents/Private users, and `maintenance_mode` toggle behavior.
2. Add static type checking (`svelte-check`) and expand integration/E2E test coverage.
3. Further reduce the MapLibre client chunk only if replacing MapLibre or reducing map functionality is acceptable.
4. Complete accessibility audit (Phase 3 in `PLAN.md`) and selectively dev-gate verbose `console.log` statements.

## Deferred until database work resumes

- Replace process-local public-form rate limiting with a shared, atomic mechanism (current in-memory limit is best-effort per Vercel function instance).
- Test schema/data dump restore on a disposable Supabase project and decide on a baseline migration workflow. (Do not run `supabase db push` or `migration repair` against production until reviewed.)
- Review indexes/slow queries and regenerate `src/database.types.ts` from a reviewed canonical schema.
- **Database `msl` → `mls` rename migration (audit required first):** App UI, URLs, REST API (`?mls=` with `msl` alias), and MCP now standardize on `MLS`, while the database still uses `msl`. Before renaming in Supabase, audit all coupled objects (`properties.msl`, `photos.msl`, `idx_photos_msl`, `properties_preview`, `property_msl_reservations`, `reserve_property_msl`, `confirm_property_msl_reservation`, `enforce_property_msl_reservation`, storage delete trigger `OLD.msl` paths, and `app_storage.insert_photo_bypass_rls`), test on a disposable restore, and deploy app query updates atomically with the SQL migration.

See [README.md](./README.md) for setup and commands and [supabase/README.md](./supabase/README.md) for database migration notes.
