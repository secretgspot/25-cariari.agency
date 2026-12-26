import { redirect, error, fail } from '@sveltejs/kit';
import { getSupabaseAdmin } from '#lib/server/supabaseAdmin.js';
import { getUserRole, isUserSuspended } from '#lib/server/accessControl.js';
import { isValidEmail } from '#lib/utils/validators.js';

/** @type {import('./$types').PageServerLoad} */
export async function load(event) {
	const session = await event.locals.getSession();
	const user = session?.user;

	if (!user) {
		redirect(307, '/login?redirectTo=/account/profile');
	}

	if (session?.is_admin) {
		redirect(307, '/admin');
	}

	if (isUserSuspended(user)) {
		error(403, 'This account has been suspended. Please contact an administrator.');
	}

	return {
		profile: {
			id: user.id,
			email: user.email || '',
			pending_email: user.new_email || '',
			full_name: user.user_metadata?.full_name || '',
			phone: user.user_metadata?.phone || '',
			role: getUserRole(user)
		}
	};
}

/** @type {import('./$types').Actions} */
export const actions = {
	default: async (event) => {
		const session = await event.locals.getSession();
		const user = session?.user;

		if (!user) {
			return fail(401, { error: 'Authentication required.' });
		}

		if (isUserSuspended(user)) {
			return fail(403, { error: 'This account has been suspended.' });
		}

		const formData = await event.request.formData();
		const fullName = String(formData.get('full_name') || '').trim();
		const phone = String(formData.get('phone') || '').trim();
		const nextEmail = String(formData.get('email') || '').trim().toLowerCase();

		if (fullName.length > 120) {
			return fail(400, { error: 'Full name must be 120 characters or fewer.' });
		}
		if (phone.length > 50) {
			return fail(400, { error: 'Phone number must be 50 characters or fewer.' });
		}
		if (!nextEmail || !isValidEmail(nextEmail) || nextEmail.length > 254) {
			return fail(400, { error: 'Please enter a valid email address.' });
		}

		try {
			const supabaseAdmin = getSupabaseAdmin();
			const { error: metaErr } = await supabaseAdmin.auth.admin.updateUserById(user.id, {
				user_metadata: {
					...(user.user_metadata || {}),
					full_name: fullName,
					phone
				}
			});

			if (metaErr) {
				return fail(400, { error: metaErr.message || 'Failed to save contact details.' });
			}

			const currentEmail = String(user.email || '').trim().toLowerCase();
			let emailPending = false;
			if (nextEmail !== currentEmail) {
				const { error: emailErr } = await event.locals.supabase.auth.updateUser({
					email: nextEmail
				});

				if (emailErr) {
					return fail(400, {
						error: `Name and phone saved, but email change failed: ${emailErr.message}`
					});
				}
				emailPending = true;
			}

			return {
				success: true,
				emailPending,
				pendingEmail: emailPending ? nextEmail : '',
				message: emailPending
					? `Profile saved! Check ${nextEmail} to confirm your new email address.`
					: 'Profile updated successfully.'
			};
		} catch (err) {
			console.error('Error updating profile:', err);
			return fail(500, { error: 'Unexpected error updating profile.' });
		}
	}
};
