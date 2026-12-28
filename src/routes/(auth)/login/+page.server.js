import { fail } from '@sveltejs/kit';
import { getSupabaseAdmin } from '#lib/server/supabaseAdmin.js';
import {
	evaluateLoginAccess,
	findAuthUserByEmail,
	getAllowPrivateAccess
} from '#lib/server/accessControl.js';
import { isEmpty } from '#lib/utils/validators.js';

/** @type {import('./$types').PageServerLoad} */
export async function load({ url, locals }) {
	const redirectTo = url.searchParams.get('redirectTo');
	const allowPrivateAccess = locals.getSiteSettings
		? (await locals.getSiteSettings()).enable_registration ?? true
		: await getAllowPrivateAccess(locals.supabase);
	return { redirectTo, allowPrivateAccess };
}

/** @type {import('./$types').Actions} */
export const actions = {
	requestCode: async ({ request, locals }) => {
		const formData = await request.formData();
		const email = String(formData.get('email') || '').trim();

		if (isEmpty(email)) {
			return fail(400, { error: 'Email address cannot be empty.', email });
		}

		const allowPrivateAccess = locals.getSiteSettings
			? (await locals.getSiteSettings()).enable_registration ?? true
			: await getAllowPrivateAccess(locals.supabase);

		let existingUser = null;
		try {
			const supabaseAdmin = getSupabaseAdmin();
			existingUser = await findAuthUserByEmail(supabaseAdmin, email);
		} catch (err) {
			console.error('Login user lookup failed:', err);
			if (!allowPrivateAccess) {
				return fail(500, {
					error: 'Unable to verify account authorization. Please try again later.',
					email
				});
			}
		}

		const decision = evaluateLoginAccess(existingUser, allowPrivateAccess);
		if (!decision.allowed) {
			return fail(403, { error: decision.reason, email });
		}

		const { error: otpError } = await locals.supabase.auth.signInWithOtp({
			email,
			options: {
				shouldCreateUser: Boolean(decision.shouldCreateUser)
			}
		});

		if (otpError) {
			return fail(400, { error: otpError.message, email });
		}

		return {
			success: true,
			message: 'A login Token has been sent to your email!',
			email
		};
	}
};
