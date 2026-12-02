/**
 * Shared site settings loader and defaults for public & admin routes.
 */
export const DEFAULT_SITE_SETTINGS = {
	id: 1,
	site_name: 'Cariari Agency',
	site_tagline: 'Costa Rica Real Estate',
	contact_email: 'info@cariari.agency',
	contact_phone: '+506 2222-2222',
	office_address: 'San José, Costa Rica',
	default_agent_email: 'agent@cariari.agency',
	social_facebook: '',
	social_instagram: '',
	social_linkedin: '',
	social_youtube: '',
	forward_inquiries_to_realtor: false,
	maintenance_mode: false,
	enable_registration: true,
	max_upload_size_mb: 10,
	allowed_image_types: 'jpg,jpeg,png,webp',
	items_per_page: 12
};

/**
 * Fetches row id=1 from `site_settings` and merges with safe defaults.
 * @param {import('@supabase/supabase-js').SupabaseClient | null | undefined} supabase
 * @returns {Promise<typeof DEFAULT_SITE_SETTINGS>}
 */
export async function getSiteSettings(supabase) {
	if (!supabase) {
		return { ...DEFAULT_SITE_SETTINGS };
	}

	try {
		const { data, error } = await supabase
			.from('site_settings')
			.select('*')
			.eq('id', 1)
			.maybeSingle();

		if (error || !data) {
			return { ...DEFAULT_SITE_SETTINGS };
		}

		return {
			...DEFAULT_SITE_SETTINGS,
			...data,
			site_name: data.site_name || DEFAULT_SITE_SETTINGS.site_name,
			site_tagline: data.site_tagline ?? DEFAULT_SITE_SETTINGS.site_tagline,
			contact_email: data.contact_email || DEFAULT_SITE_SETTINGS.contact_email,
			contact_phone: data.contact_phone ?? DEFAULT_SITE_SETTINGS.contact_phone,
			office_address: data.office_address ?? DEFAULT_SITE_SETTINGS.office_address,
			default_agent_email: data.default_agent_email || data.contact_email || DEFAULT_SITE_SETTINGS.default_agent_email
		};
	} catch {
		return { ...DEFAULT_SITE_SETTINGS };
	}
}
