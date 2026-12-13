import { createServerClient } from '@supabase/ssr';
import { PUBLIC_SUPABASE_URL, PUBLIC_SUPABASE_ANON_KEY } from '$app/env/public';
import { dev } from '$app/env';
import { getSiteSettings } from '#lib/server/siteSettings.js';
import { evaluateMaintenanceRequest } from '#lib/server/maintenance.js';

/** @type {import('@sveltejs/kit/hooks').Handle} */
export async function handle({ event, resolve }) {
	event.locals.supabase = createServerClient(PUBLIC_SUPABASE_URL, PUBLIC_SUPABASE_ANON_KEY, {
		cookies: {
			getAll: () => event.cookies.getAll(),
			setAll: (cookiesToSet) => {
				cookiesToSet.forEach(({ name, value, options }) => {
					const cookieOptions = {
						...options,
						path: '/',
					};
					if (dev) {
						cookieOptions.secure = false;
						delete cookieOptions.domain;
					}
					event.cookies.set(name, value, cookieOptions);
				});
			},
		},
	})


	let cachedSiteSettingsPromise;
	event.locals.getSiteSettings = () => {
		if (!cachedSiteSettingsPromise) {
			cachedSiteSettingsPromise = getSiteSettings(event.locals.supabase);
		}
		return cachedSiteSettingsPromise;
	};

	let cachedSessionPromise;
	event.locals.getSession = () => {
		if (!cachedSessionPromise) {
			cachedSessionPromise = (async () => {
				const [
					{
						data: { user },
						error
					},
					siteSettings
				] = await Promise.all([
					event.locals.supabase.auth.getUser(),
					event.locals.getSiteSettings()
				]);

				const allow_private_access = siteSettings?.enable_registration ?? true;

				if (error || !user) {
					console.log('hooks.server.js: user authentication failed 👎');
					return {
						user: null,
						is_logged_in: false,
						is_admin: false,
						is_agent: false,
						allow_private_access
					};
				}

				const is_logged_in = true;
				const is_admin = Boolean(user?.app_metadata?.claims_admin);
				const is_agent = Boolean(user?.app_metadata?.claims_agent);

				return {
					user,
					is_admin,
					is_agent,
					is_logged_in,
					allow_private_access
				};
			})();
		}
		return cachedSessionPromise;
	};

	event.locals.supabase.auth.onAuthStateChange((event, session) => {
		if (event === 'SIGNED_IN') {
			console.log('hooks.server.js: User has signed in 🔥');
		} else if (event === 'SIGNED_OUT') {
			console.log('hooks.server.js: User has signed out 💥');
		}
	});

	const [siteSettings, session] = await Promise.all([
		event.locals.getSiteSettings(),
		event.locals.getSession()
	]);

	const maintenance = evaluateMaintenanceRequest({
		maintenanceMode: Boolean(siteSettings?.maintenance_mode),
		isAdmin: Boolean(session?.is_admin),
		pathname: event.url.pathname,
		method: event.request.method
	});

	event.locals.maintenanceBlocked = maintenance.blocked;

	if (maintenance.immediate503) {
		if (event.url.pathname.startsWith('/api')) {
			return new Response(
				JSON.stringify({ error: 'Site is temporarily unavailable for scheduled maintenance.' }),
				{
					status: 503,
					headers: {
						'Content-Type': 'application/json',
						'Retry-After': '3600'
					}
				}
			);
		}
		return new Response('Service Unavailable: Scheduled maintenance in progress.', {
			status: 503,
			headers: {
				'Content-Type': 'text/plain; charset=utf-8',
				'Retry-After': '3600'
			}
		});
	}

	const response = await resolve(event, {
		filterSerializedResponseHeaders(name) {
			return name === 'content-range' || name === 'x-supabase-api-version'
		},
	});

	if (
		maintenance.rewriteHtmlStatus503 &&
		response.status === 200 &&
		response.headers.get('content-type')?.includes('text/html')
	) {
		const headers = new Headers(response.headers);
		headers.set('Retry-After', '3600');
		return new Response(response.body, {
			status: 503,
			statusText: 'Service Unavailable',
			headers
		});
	}

	return response;
}
