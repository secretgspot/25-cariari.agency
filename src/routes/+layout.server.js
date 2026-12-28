import { getSiteSettings, toPublicSiteSettings } from '#lib/server/siteSettings.js';
import { isMaintenanceExemptPath } from '#lib/server/maintenance.js';

/** @type {import('./$types').LayoutServerLoad} */
export async function load({ locals, url }) {
	const [{ session, user, is_logged_in, is_admin, is_agent, allow_private_access }, siteSettings] =
		await Promise.all([
			locals.getSession(),
			locals.getSiteSettings ? locals.getSiteSettings() : getSiteSettings(locals.supabase)
		]);

	const maintenanceMode = Boolean(siteSettings?.maintenance_mode);
	const maintenanceBlocked =
		typeof locals.maintenanceBlocked === 'boolean'
			? locals.maintenanceBlocked
			: maintenanceMode && !is_admin && !isMaintenanceExemptPath(url.pathname);

	return {
		session,
		user,
		is_logged_in,
		is_admin,
		is_agent,
		allow_private_access,
		siteSettings: toPublicSiteSettings(siteSettings, {
			includeContactEmail: maintenanceBlocked || Boolean(is_admin)
		}),
		maintenanceMode,
		maintenanceBlocked
	};
}