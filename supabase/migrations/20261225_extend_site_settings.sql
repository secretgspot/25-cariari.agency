-- Extend site_settings for white-label agency readiness:
-- - site_url (canonical domain override for sitemap/JSON-LD)
-- - google_analytics_id (optional GA4 measurement ID, e.g. G-XXXXXXXXXX)
-- - ads_enabled & ad_server_url (toggleable ad slots & configurable endpoint)
-- - map_center_lat/lng & map_bounds_enabled/sw/ne (configurable map region)

ALTER TABLE public.site_settings
	ADD COLUMN IF NOT EXISTS site_url text DEFAULT '',
	ADD COLUMN IF NOT EXISTS google_analytics_id text DEFAULT '',
	ADD COLUMN IF NOT EXISTS ads_enabled boolean NOT NULL DEFAULT true,
	ADD COLUMN IF NOT EXISTS ad_server_url text DEFAULT '',
	ADD COLUMN IF NOT EXISTS map_center_lat double precision NOT NULL DEFAULT 9.97088,
	ADD COLUMN IF NOT EXISTS map_center_lng double precision NOT NULL DEFAULT -84.16046,
	ADD COLUMN IF NOT EXISTS map_bounds_enabled boolean NOT NULL DEFAULT true,
	ADD COLUMN IF NOT EXISTS map_bounds_sw_lat double precision NOT NULL DEFAULT 9.962,
	ADD COLUMN IF NOT EXISTS map_bounds_sw_lng double precision NOT NULL DEFAULT -84.1789,
	ADD COLUMN IF NOT EXISTS map_bounds_ne_lat double precision NOT NULL DEFAULT 9.9842,
	ADD COLUMN IF NOT EXISTS map_bounds_ne_lng double precision NOT NULL DEFAULT -84.1423;

NOTIFY pgrst, 'reload schema';
