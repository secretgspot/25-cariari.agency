import { redirect, error, fail } from '@sveltejs/kit';
import { getSupabaseAdmin } from '#lib/server/supabaseAdmin.js';
import {
	findAuthUserByEmail,
	getUserRole,
	isUserSuspended,
	listAllAuthUsers
} from '#lib/server/accessControl.js';

function isValidEmail(email) {
	return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

/** @type {import('./$types').PageServerLoad} */
export async function load(event) {
	const { user, is_admin, allow_private_access } = await event.locals.getSession();

	if (!user) {
		redirect(307, '/login?redirectTo=/admin/users');
	}

	if (!is_admin) {
		error(403, 'Unauthorized: Administrator access required');
	}

	const supabaseAdmin = getSupabaseAdmin();

	const [authUsers, propertiesResult] = await Promise.all([
		listAllAuthUsers(supabaseAdmin),
		supabaseAdmin.from('properties').select('id, user_id')
	]);

	const propertyCounts = new Map();
	if (!propertiesResult.error && Array.isArray(propertiesResult.data)) {
		for (const prop of propertiesResult.data) {
			if (prop.user_id) {
				propertyCounts.set(prop.user_id, (propertyCounts.get(prop.user_id) || 0) + 1);
			}
		}
	}

	const roleOrder = { admin: 0, agent: 1, private: 2, anon: 3 };

	const users = authUsers
		.map((u) => {
			const role = getUserRole(u);
			return {
				id: u.id,
				email: u.email || '',
				full_name: u.user_metadata?.full_name || '',
				phone: u.user_metadata?.phone || '',
				role,
				suspended: isUserSuspended(u),
				created_at: u.created_at,
				last_sign_in_at: u.last_sign_in_at || null,
				propertyCount: propertyCounts.get(u.id) || 0
			};
		})
		.sort((a, b) => {
			const orderDiff = (roleOrder[a.role] ?? 9) - (roleOrder[b.role] ?? 9);
			if (orderDiff !== 0) return orderDiff;
			return a.email.localeCompare(b.email);
		});

	return {
		users,
		currentUserId: user.id,
		allowPrivateAccess: allow_private_access
	};
}

/** @type {import('./$types').Actions} */
export const actions = {
	create: async (event) => {
		const { user: currentUser, is_admin } = await event.locals.getSession();
		if (!currentUser || !is_admin) {
			return fail(403, { error: 'Unauthorized: Administrator access required' });
		}

		const formData = await event.request.formData();
		const email = String(formData.get('email') || '').trim().toLowerCase();
		const full_name = String(formData.get('full_name') || '').trim();
		const phone = String(formData.get('phone') || '').trim();
		const role = String(formData.get('role') || 'agent');

		if (!email || !isValidEmail(email)) {
			return fail(400, { error: 'Please enter a valid email address.' });
		}

		if (!['agent', 'admin', 'private'].includes(role)) {
			return fail(400, { error: 'Invalid role selected.' });
		}

		const supabaseAdmin = getSupabaseAdmin();

		const existing = await findAuthUserByEmail(supabaseAdmin, email);
		if (existing) {
			return fail(400, { error: `An account with email ${email} already exists.` });
		}

		const { data: created, error: createError } = await supabaseAdmin.auth.admin.createUser({
			email,
			email_confirm: true,
			app_metadata: {
				claims_admin: role === 'admin',
				claims_agent: role === 'agent'
			},
			user_metadata: {
				full_name,
				phone
			}
		});

		if (createError) {
			return fail(500, { error: `Failed to create user: ${createError.message}` });
		}

		console.log(`👤 Created ${role} user ${created.user?.email} by admin ${currentUser.id}`);
		return {
			success: true,
			message: `User ${email} (${role}) created successfully.`
		};
	},

	update: async (event) => {
		const { user: currentUser, is_admin } = await event.locals.getSession();
		if (!currentUser || !is_admin) {
			return fail(403, { error: 'Unauthorized: Administrator access required' });
		}

		const formData = await event.request.formData();
		const id = String(formData.get('id') || '').trim();
		const email = String(formData.get('email') || '').trim().toLowerCase();
		const full_name = String(formData.get('full_name') || '').trim();
		const phone = String(formData.get('phone') || '').trim();
		const role = String(formData.get('role') || 'private');
		const suspended = formData.get('suspended') === 'true' || formData.get('suspended') === 'on';

		if (!id) {
			return fail(400, { error: 'User ID is required.' });
		}
		if (!email || !isValidEmail(email)) {
			return fail(400, { error: 'Please enter a valid email address.' });
		}
		if (!['agent', 'admin', 'private'].includes(role)) {
			return fail(400, { error: 'Invalid role selected.' });
		}

		if (id === currentUser.id) {
			if (role !== 'admin') {
				return fail(400, { error: 'You cannot remove your own Administrator role.' });
			}
			if (suspended) {
				return fail(400, { error: 'You cannot suspend your own account.' });
			}
		}

		const supabaseAdmin = getSupabaseAdmin();
		const { data: existingData, error: fetchErr } = await supabaseAdmin.auth.admin.getUserById(id);
		if (fetchErr || !existingData?.user) {
			return fail(404, { error: 'User not found.' });
		}

		const existingUser = existingData.user;

		const { error: updateError } = await supabaseAdmin.auth.admin.updateUserById(id, {
			email,
			app_metadata: {
				...(existingUser.app_metadata || {}),
				claims_admin: role === 'admin',
				claims_agent: role === 'agent'
			},
			user_metadata: {
				...(existingUser.user_metadata || {}),
				full_name,
				phone
			},
			ban_duration: suspended ? '876000h' : 'none'
		});

		if (updateError) {
			return fail(500, { error: `Failed to update user: ${updateError.message}` });
		}

		console.log(`✏️ Updated user ${email} (role: ${role}, suspended: ${suspended}) by admin ${currentUser.id}`);
		return {
			success: true,
			message: `Updated ${email} successfully.`
		};
	},

	delete: async (event) => {
		const { user: currentUser, is_admin } = await event.locals.getSession();
		if (!currentUser || !is_admin) {
			return fail(403, { error: 'Unauthorized: Administrator access required' });
		}

		const formData = await event.request.formData();
		const id = String(formData.get('id') || '').trim();

		if (!id) {
			return fail(400, { error: 'User ID is required.' });
		}

		if (id === currentUser.id) {
			return fail(400, { error: 'You cannot delete your own administrator account.' });
		}

		const supabaseAdmin = getSupabaseAdmin();

		// 1. Reassign all properties & photos owned by this user to the deleting Admin
		const { data: reassignedProps, error: propReassignErr } = await supabaseAdmin
			.from('properties')
			.update({ user_id: currentUser.id })
			.eq('user_id', id)
			.select('id');

		if (propReassignErr) {
			return fail(500, {
				error: `Failed to reassign user properties to Admin: ${propReassignErr.message}`
			});
		}

		const { error: photoReassignErr } = await supabaseAdmin
			.from('photos')
			.update({ user_id: currentUser.id })
			.eq('user_id', id);

		if (photoReassignErr) {
			return fail(500, {
				error: `Failed to reassign user photos to Admin: ${photoReassignErr.message}`
			});
		}

		// 2. Delete user from Supabase Auth
		const { error: deleteError } = await supabaseAdmin.auth.admin.deleteUser(id);
		if (deleteError) {
			return fail(500, { error: `Failed to delete user: ${deleteError.message}` });
		}

		const count = reassignedProps?.length || 0;
		console.log(`🗑️ Deleted user ${id} by admin ${currentUser.id} (${count} properties reassigned to admin)`);

		return {
			success: true,
			message:
				count > 0
					? `User deleted. ${count} ${count === 1 ? 'property was' : 'properties were'} reassigned to your Admin account.`
					: 'User deleted successfully.'
		};
	}
};
