import { redirect, error } from '@sveltejs/kit';
import { getSupabaseAdmin } from '#lib/server/supabaseAdmin.js';
import {
	canAccessPropertyManagement,
	getUserRole,
	isUserSuspended
} from '#lib/server/accessControl.js';

/** @type {import('./$types').PageServerLoad} */
export async function load(event) {
	const session = await event.locals.getSession();
	const user = session?.user;
	const allowPrivateAccess = Boolean(session?.allow_private_access);

	if (!user) {
		redirect(307, '/login?redirectTo=/account');
	}

	if (session?.is_admin) {
		redirect(307, '/admin');
	}

	if (isUserSuspended(user)) {
		error(403, 'This account has been suspended. Please contact an administrator.');
	}

	const canManageInquiries = canAccessPropertyManagement(user, allowPrivateAccess);
	let totalInquiries = 0;
	let newInquiries = 0;
	let activeListings = 0;

	try {
		const supabaseAdmin = getSupabaseAdmin();
		const { data: ownedProps } = await supabaseAdmin
			.from('properties_preview')
			.select('id, is_active')
			.eq('user_id', user.id);

		const ownedIds = (ownedProps || []).map((p) => p.id).filter(Boolean);
		activeListings = (ownedProps || []).filter((p) => p.is_active !== false).length;

		if (canManageInquiries && ownedIds.length > 0) {
			const [{ count: totalCount }, { count: newCount }] = await Promise.all([
				supabaseAdmin
					.from('inquiries')
					.select('*', { count: 'exact', head: true })
					.in('property_id', ownedIds),
				supabaseAdmin
					.from('inquiries')
					.select('*', { count: 'exact', head: true })
					.in('property_id', ownedIds)
					.eq('status', 'new')
			]);
			totalInquiries = totalCount ?? 0;
			newInquiries = newCount ?? 0;
		}
	} catch (err) {
		console.warn('Account hub summary warning:', err);
	}

	return {
		profile: {
			email: user.email || '',
			full_name: user.user_metadata?.full_name || '',
			phone: user.user_metadata?.phone || '',
			role: getUserRole(user)
		},
		canManageInquiries,
		quickCounts: {
			activeListings,
			totalInquiries,
			newInquiries
		}
	};
}
