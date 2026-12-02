import { createServerClient } from '@supabase/ssr';
import { PUBLIC_SUPABASE_URL, PUBLIC_SUPABASE_ANON_KEY } from '$app/env/public';
import { dev } from '$app/env';
import { getAllowPrivateAccess } from '#lib/server/accessControl.js';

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


	/**
	 * a little helper that is called for every page.
	 * for example, as part of the load function in src/routes/+layout.ts
	 */
	event.locals.getSession = async () => {
		const [
			{
				data: { user },
				error,
			},
			allow_private_access
		] = await Promise.all([
			event.locals.supabase.auth.getUser(),
			getAllowPrivateAccess(event.locals.supabase)
		]);

		if (error || !user) {
			console.log('hooks.server.js: user authentication failed 👎');
			return {
				user: null,
				is_logged_in: false,
				is_admin: false,
				is_agent: false,
				allow_private_access
			}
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
		}
	}

	event.locals.supabase.auth.onAuthStateChange((event, session) => {
		if (event === 'SIGNED_IN') {
			console.log('hooks.server.js: User has signed in 🔥');
		} else if (event === 'SIGNED_OUT') {
			console.log('hooks.server.js: User has signed out 💥');
		}
	});

	return resolve(event, {
		filterSerializedResponseHeaders(name) {
			return name === 'content-range' || name === 'x-supabase-api-version'
		},
	});
}
