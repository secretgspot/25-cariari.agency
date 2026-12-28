/**
 * Shared site settings loader and defaults for public & admin routes.
 */
export const DEFAULT_SITE_SETTINGS = {
	id: 1,
	site_name: 'Cariari Agency',
	site_tagline: 'Costa Rica Real Estate',
	site_url: '',
	contact_email: 'info@cariari.agency',
	contact_phone: '+506 2222-2222',
	office_address: 'San José, Costa Rica',
	default_agent_email: 'agent@cariari.agency',
	social_facebook: '',
	social_instagram: '',
	social_linkedin: '',
	social_youtube: '',
	google_analytics_id: '',
	ads_enabled: true,
	ad_server_url: '',
	map_center_lat: 9.97088,
	map_center_lng: -84.16046,
	map_bounds_enabled: true,
	map_bounds_sw_lat: 9.962,
	map_bounds_sw_lng: -84.1789,
	map_bounds_ne_lat: 9.9842,
	map_bounds_ne_lng: -84.1423,
	forward_inquiries_to_realtor: false,
	maintenance_mode: false,
	enable_registration: true,
	max_upload_size_mb: 10,
	allowed_image_types: 'jpg,jpeg,png,webp',
	items_per_page: 12
};

function toFiniteNumber(val, fallback) {
	const num = Number(val);
	return Number.isFinite(num) ? num : fallback;
}

let cachedGetSupabaseAdmin;

async function resolveSettingsClient(fallbackSupabase, useAdminClient = true) {
	if (useAdminClient) {
		try {
			if (!cachedGetSupabaseAdmin) {
				const mod = await import('./supabaseAdmin.js');
				cachedGetSupabaseAdmin = mod.getSupabaseAdmin;
			}
			const adminClient = cachedGetSupabaseAdmin();
			if (adminClient) return adminClient;
		} catch {
			// Outside SvelteKit runtime (e.g. unit tests) or missing service key: fall back cleanly
		}
	}
	return fallbackSupabase || null;
}

/**
 * Fetches row id=1 from `site_settings` (preferring server Service Role so public/anon routes
 * never fall back to stale defaults due to RLS) and merges with safe defaults.
 * @param {import('@supabase/supabase-js').SupabaseClient | null | undefined} [supabase]
 * @param {{ useAdminClient?: boolean }} [options]
 * @returns {Promise<typeof DEFAULT_SITE_SETTINGS>}
 */
export async function getSiteSettings(supabase, { useAdminClient = true } = {}) {
	const client = await resolveSettingsClient(supabase, useAdminClient);
	if (!client) {
		return { ...DEFAULT_SITE_SETTINGS };
	}

	try {
		const { data, error } = await client
			.from('site_settings')
			.select('*')
			.eq('id', 1)
			.maybeSingle();

		if (error) {
			console.error('⚠️ Failed to load site_settings:', error.message);
			return { ...DEFAULT_SITE_SETTINGS };
		}

		if (!data) {
			console.warn('⚠️ site_settings row id=1 not found or blocked by RLS; using defaults.');
			return { ...DEFAULT_SITE_SETTINGS };
		}

		return {
			...DEFAULT_SITE_SETTINGS,
			...data,
			site_name: data.site_name || DEFAULT_SITE_SETTINGS.site_name,
			site_tagline: data.site_tagline ?? DEFAULT_SITE_SETTINGS.site_tagline,
			site_url: data.site_url ?? DEFAULT_SITE_SETTINGS.site_url,
			contact_email: data.contact_email || DEFAULT_SITE_SETTINGS.contact_email,
			contact_phone: data.contact_phone ?? DEFAULT_SITE_SETTINGS.contact_phone,
			office_address: data.office_address ?? DEFAULT_SITE_SETTINGS.office_address,
			default_agent_email:
				data.default_agent_email || data.contact_email || DEFAULT_SITE_SETTINGS.default_agent_email,
			google_analytics_id: data.google_analytics_id ?? DEFAULT_SITE_SETTINGS.google_analytics_id,
			ads_enabled: data.ads_enabled ?? DEFAULT_SITE_SETTINGS.ads_enabled,
			ad_server_url: data.ad_server_url ?? DEFAULT_SITE_SETTINGS.ad_server_url,
			map_center_lat: toFiniteNumber(data.map_center_lat, DEFAULT_SITE_SETTINGS.map_center_lat),
			map_center_lng: toFiniteNumber(data.map_center_lng, DEFAULT_SITE_SETTINGS.map_center_lng),
			map_bounds_enabled: data.map_bounds_enabled ?? DEFAULT_SITE_SETTINGS.map_bounds_enabled,
			map_bounds_sw_lat: toFiniteNumber(
				data.map_bounds_sw_lat,
				DEFAULT_SITE_SETTINGS.map_bounds_sw_lat
			),
			map_bounds_sw_lng: toFiniteNumber(
				data.map_bounds_sw_lng,
				DEFAULT_SITE_SETTINGS.map_bounds_sw_lng
			),
			map_bounds_ne_lat: toFiniteNumber(
				data.map_bounds_ne_lat,
				DEFAULT_SITE_SETTINGS.map_bounds_ne_lat
			),
			map_bounds_ne_lng: toFiniteNumber(
				data.map_bounds_ne_lng,
				DEFAULT_SITE_SETTINGS.map_bounds_ne_lng
			)
		};
	} catch (err) {
		console.error('⚠️ Unexpected error loading site_settings:', err);
		return { ...DEFAULT_SITE_SETTINGS };
	}
}

/**
 * Projects `siteSettings` to fields intended for public browser serialization,
 * keeping internal inquiry-routing addresses and admin metadata server-only.
 * @param {Record<string, any> | null | undefined} siteSettings
 * @param {{ includeContactEmail?: boolean }} [options]
 */
export function toPublicSiteSettings(siteSettings, { includeContactEmail = false } = {}) {
	const merged = { ...DEFAULT_SITE_SETTINGS, ...(siteSettings || {}) };
	const {
		contact_email,
		default_agent_email: _defaultAgentEmail,
		forward_inquiries_to_realtor: _forwardInquiries,
		updated_by: _updatedBy,
		...publicFields
	} = merged;

	return includeContactEmail ? { ...publicFields, contact_email } : publicFields;
}
