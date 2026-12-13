import { redirect, error } from '@sveltejs/kit';
import { getSupabaseAdmin } from '#lib/server/supabaseAdmin.js';
import { getUserRole, listAllAuthUsers } from '#lib/server/accessControl.js';

/** @type {import('./$types').PageServerLoad} */
export async function load(event) {
	const session = await event.locals.getSession();
	const user = session?.user;
	const is_admin = session?.is_admin;

	if (!user) {
		redirect(307, '/login?redirectTo=/admin');
	}

	if (!is_admin) {
		error(403, 'Unauthorized: Administrator access required');
	}

	const supabase = event.locals.supabase;

	// Fetch quick counts for the hub cards
	const { count: propertyCount } = await supabase
		.from('properties_preview')
		.select('*', { count: 'exact', head: true })
		.eq('is_active', true);

	let inquiryCount = 0;
	let newInquiryCount = 0;
	try {
		const supabaseAdmin = getSupabaseAdmin();
		const [{ count: totalCount }, { count: newCount }] = await Promise.all([
			supabaseAdmin.from('inquiries').select('*', { count: 'exact', head: true }),
			supabaseAdmin
				.from('inquiries')
				.select('*', { count: 'exact', head: true })
				.eq('status', 'new')
		]);
		inquiryCount = totalCount ?? 0;
		newInquiryCount = newCount ?? 0;
	} catch (e) {
		console.warn('Inquiries count head query warning:', e);
	}

	let userCount = 0;
	let agentCount = 0;
	try {
		const users = await listAllAuthUsers(getSupabaseAdmin());
		userCount = users.length;
		agentCount = users.filter((u) => {
			const r = getUserRole(u);
			return r === 'agent' || r === 'admin';
		}).length;
	} catch (e) {
		console.warn('User count lookup warning:', e);
	}

	return {
		user,
		is_admin: true,
		quickCounts: {
			activeProperties: propertyCount ?? 0,
			totalInquiries: inquiryCount,
			newInquiries: newInquiryCount,
			totalUsers: userCount,
			agencyStaff: agentCount
		}
	};
}
