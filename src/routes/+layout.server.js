import { getSiteSettings } from '#lib/server/siteSettings.js';

/** @type {import('./$types').LayoutServerLoad} */
export async function load({ locals: { getSession, supabase } }) {
	const [{ session, user, is_logged_in, is_admin, is_agent, allow_private_access }, siteSettings] =
		await Promise.all([getSession(), getSiteSettings(supabase)]);

	return {
		session,
		user,
		is_logged_in,
		is_admin,
		is_agent,
		allow_private_access,
		siteSettings
	};
}