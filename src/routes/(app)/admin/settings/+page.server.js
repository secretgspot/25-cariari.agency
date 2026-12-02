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

	const settings = await getSiteSettings(event.locals.supabase);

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
		const forward_inquiries_to_realtor =
			formData.get('forward_inquiries_to_realtor') === 'on' ||
			formData.get('forward_inquiries_to_realtor') === 'true';
		const maintenance_mode =
			formData.get('maintenance_mode') === 'on' ||
			formData.get('maintenance_mode') === 'true';
		const enable_registration =
			formData.get('enable_registration') === 'on' ||
			formData.get('enable_registration') === 'true';

		const site_name = formData.get('site_name')?.toString().trim() || 'Cariari Agency';
		const site_tagline = formData.get('site_tagline')?.toString().trim() || '';
		const contact_email =
			formData.get('contact_email')?.toString().trim() || 'info@cariari.agency';
		const contact_phone = formData.get('contact_phone')?.toString().trim() || '';
		const office_address = formData.get('office_address')?.toString().trim() || '';
		const default_agent_email =
			formData.get('default_agent_email')?.toString().trim() || contact_email;
		const social_facebook = formData.get('social_facebook')?.toString().trim() || '';
		const social_instagram = formData.get('social_instagram')?.toString().trim() || '';
		const social_linkedin = formData.get('social_linkedin')?.toString().trim() || '';
		const social_youtube = formData.get('social_youtube')?.toString().trim() || '';

		const payload = {
			id: 1,
			site_name,
			site_tagline,
			contact_email,
			contact_phone,
			office_address,
			default_agent_email,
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
