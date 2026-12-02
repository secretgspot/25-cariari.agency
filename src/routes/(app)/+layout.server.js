/** @type {import('./$types').LayoutServerLoad} */
// import { AuthApiError } from '@supabase/supabase-js';
import { redirect, error, fail } from '@sveltejs/kit';

export async function load(event) {
	const { user, is_admin, is_agent, allow_private_access } = await event.locals.getSession();

	if (!user) {
		console.log('(app)/+layout.server: no authenticated user detected 👎');
		return { allow_private_access };
	}

	// Get auth cookies for client
	const { data: { session } } = await event.locals.supabase.auth.getSession();
	const cookies = session?.cookies || [];

	/////// SANITY CHECK ////////
	console.log('(app)/+layout.server: authenticated user detected 👍');
	console.log(`${is_admin ? '🔥' : is_agent ? '💼' : '👻'}👤: ${user.id} 🌐${event.url.pathname}`);

	return {
		user,
		is_admin,
		is_agent,
		allow_private_access,
		cookies
	}
}