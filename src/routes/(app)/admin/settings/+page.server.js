import { redirect, error, fail } from '@sveltejs/kit';
import { getSiteSettings } from '#lib/server/siteSettings.js';

/** @type {import('./$types').PageServerLoad} */
export async function load(event) {
	const session = await event.locals.getSession();
	const user = session?.user;
	const is_admin = session?.is_admin;

	if (!user) {
		redirect(307, '/login?redirectTo=/admin/settings');
	}

	if (!is_admin) {
		error(403, 'Unauthorized: Administrator access required');
	}

	const settings = event.locals.getSiteSettings
		? await event.locals.getSiteSettings()
		: await getSiteSettings(event.locals.supabase);

	return {
		settings,
		user,
		is_admin: true
	};
}

/** @type {import('./$types').Actions} */
export const actions = {
	default: async (event) => {
		const session = await event.locals.getSession();
		const user = session?.user;
		const is_admin = session?.is_admin;

		if (!user || !is_admin) {
			return fail(403, { error: 'Unauthorized: Administrator access required' });
		}

		const formData = await event.request.formData();

		// Parse boolean and text values
		const isChecked = (name) => {
			const val = formData.get(name);
			return val === 'on' || val === 'true';
		};
		const parseCoord = (name, fallback, min, max) => {
			const raw = formData.get(name)?.toString().trim();
			if (!raw) return fallback;
			const num = Number(raw);
			return Number.isFinite(num) && num >= min && num <= max ? num : null;
		};

		const forward_inquiries_to_realtor = isChecked('forward_inquiries_to_realtor');
		const maintenance_mode = isChecked('maintenance_mode');
		const enable_registration = isChecked('enable_registration');
		const ads_enabled = isChecked('ads_enabled');
		const map_bounds_enabled = isChecked('map_bounds_enabled');

		const site_name = formData.get('site_name')?.toString().trim() || 'Cariari Agency';
		const site_tagline = formData.get('site_tagline')?.toString().trim() || '';
		const site_url = formData.get('site_url')?.toString().trim() || '';
		const contact_email =
			formData.get('contact_email')?.toString().trim() || 'info@cariari.agency';
		const contact_phone = formData.get('contact_phone')?.toString().trim() || '';
		const office_address = formData.get('office_address')?.toString().trim() || '';
		const default_agent_email =
			formData.get('default_agent_email')?.toString().trim() || contact_email;
		const google_analytics_id = formData.get('google_analytics_id')?.toString().trim() || '';
		const ad_server_url = formData.get('ad_server_url')?.toString().trim() || '';
		const social_facebook = formData.get('social_facebook')?.toString().trim() || '';
		const social_instagram = formData.get('social_instagram')?.toString().trim() || '';
		const social_linkedin = formData.get('social_linkedin')?.toString().trim() || '';
		const social_youtube = formData.get('social_youtube')?.toString().trim() || '';

		if (google_analytics_id && !/^(?:G|GT|AW|UA)-[A-Z0-9-]+$/i.test(google_analytics_id)) {
			return fail(400, {
				error: 'Google Analytics Tag must look like G-XXXXXXXXXX (or leave blank to disable).'
			});
		}

		const map_center_lat = parseCoord('map_center_lat', 9.97088, -90, 90);
		const map_center_lng = parseCoord('map_center_lng', -84.16046, -180, 180);
		const map_bounds_sw_lat = parseCoord('map_bounds_sw_lat', 9.962, -90, 90);
		const map_bounds_sw_lng = parseCoord('map_bounds_sw_lng', -84.1789, -180, 180);
		const map_bounds_ne_lat = parseCoord('map_bounds_ne_lat', 9.9842, -90, 90);
		const map_bounds_ne_lng = parseCoord('map_bounds_ne_lng', -84.1423, -180, 180);

		if (
			map_center_lat === null ||
			map_center_lng === null ||
			map_bounds_sw_lat === null ||
			map_bounds_sw_lng === null ||
			map_bounds_ne_lat === null ||
			map_bounds_ne_lng === null
		) {
			return fail(400, { error: 'Map coordinates must be valid latitude/longitude numbers.' });
		}

		if (map_bounds_sw_lat >= map_bounds_ne_lat || map_bounds_sw_lng >= map_bounds_ne_lng) {
			return fail(400, {
				error: 'Map Southwest bounds must be strictly less than Northeast bounds.'
			});
		}

		const payload = {
			id: 1,
			site_name,
			site_tagline,
			site_url,
			contact_email,
			contact_phone,
			office_address,
			default_agent_email,
			google_analytics_id,
			ads_enabled,
			ad_server_url,
			map_center_lat,
			map_center_lng,
			map_bounds_enabled,
			map_bounds_sw_lat,
			map_bounds_sw_lng,
			map_bounds_ne_lat,
			map_bounds_ne_lng,
			social_facebook,
			social_instagram,
			social_linkedin,
			social_youtube,
			forward_inquiries_to_realtor,
			maintenance_mode,
			enable_registration,
			updated_at: new Date().toISOString(),
			updated_by: user.id
		};

		const supabase = event.locals.supabase;
		const { error: updateError } = await supabase
			.from('site_settings')
			.upsert(payload, { onConflict: 'id' });

		if (updateError) {
			console.error('Error saving site_settings:', updateError);
			return fail(500, {
				error: `Failed to save settings: ${updateError.message}`,
				values: payload
			});
		}

		return {
			success: true,
			message: 'Settings saved successfully'
		};
	}
};
