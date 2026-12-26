import { redirect, error, fail } from '@sveltejs/kit';
import { getSupabaseAdmin } from '#lib/server/supabaseAdmin.js';
import {
	canAccessPropertyManagement,
	canAccessPropertyInquiry,
	getUserRole,
	listAllAuthUsers
} from '#lib/server/accessControl.js';
import {
	VALID_INQUIRY_STATUSES,
	countInquiriesByStatus,
	normalizeInquiryStatus
} from '#lib/inquiries/inquiryUtils.js';

export { canAccessPropertyInquiry };

const UUID_PATTERN =
	/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Resolves and authorizes the caller for inquiry management routes/actions.
 * @param {import('@sveltejs/kit').RequestEvent} event
 * @param {{ adminOnly?: boolean }} [options]
 */
async function requireInquiryAccess(event, { adminOnly = false } = {}) {
	const session = await event.locals.getSession();
	const user = session?.user;
	const isAdmin = Boolean(session?.is_admin);
	const isAgent = Boolean(session?.is_agent);
	const allowPrivateAccess = Boolean(session?.allow_private_access);

	if (!user) {
		const target = `${event.url.pathname}${event.url.search}`;
		redirect(307, `/login?redirectTo=${encodeURIComponent(target)}`);
	}

	if (adminOnly && !isAdmin) {
		error(403, 'Unauthorized: Administrator access required');
	}

	if (!canAccessPropertyManagement(user, allowPrivateAccess)) {
		error(
			403,
			'Inquiry management is currently restricted to agency agents and administrators.'
		);
	}

	return { user, isAdmin, isAgent, allowPrivateAccess, role: getUserRole(user) };
}

/**
 * Loads role-scoped inquiries, property choices, and (for admins) owner choices.
 * Uses `getSupabaseAdmin()` after strict server-side authorization and ownership filtering.
 * @param {import('@sveltejs/kit').RequestEvent} event
 * @param {{ adminOnly?: boolean }} [options]
 */
export async function loadScopedInquiries(event, { adminOnly = false } = {}) {
	const { user, isAdmin, isAgent, allowPrivateAccess, role } = await requireInquiryAccess(
		event,
		{ adminOnly }
	);

	const supabaseAdmin = getSupabaseAdmin();

	// 1. Fetch accessible properties (all for Admin; strictly user_id = user.id otherwise)
	let propsQuery = supabaseAdmin
		.from('properties_preview')
		.select('id, msl, address, price, rent, photo, is_active, user_id, contact_realtor')
		.order('created_at', { ascending: false });

	if (!isAdmin) {
		propsQuery = propsQuery.eq('user_id', user.id);
	}

	const { data: propertiesData, error: propsError } = await propsQuery;
	if (propsError) {
		console.error('Error loading properties for inquiries:', propsError);
		error(500, 'Failed to load property metadata for inquiries.');
	}

	const accessibleProperties = propertiesData || [];
	const propById = new Map();
	const propByMsl = new Map();
	for (const p of accessibleProperties) {
		if (p?.id) propById.set(p.id, p);
		if (p?.msl) propByMsl.set(String(p.msl).trim().toLowerCase(), p);
	}

	// 2. For Admins, map owner user_id -> display info for the Owner/Agent filter
	const ownerMap = new Map();
	if (isAdmin) {
		try {
			const users = await listAllAuthUsers(supabaseAdmin);
			for (const u of users) {
				ownerMap.set(u.id, {
					id: u.id,
					email: u.email || '',
					full_name: u.user_metadata?.full_name || '',
					role: getUserRole(u)
				});
			}
		} catch (err) {
			console.warn('Could not load auth users for inquiry owner filter:', err);
		}
	}

	// 3. Fetch scoped inquiries
	let rawInquiries = [];
	const ownedPropertyIds = accessibleProperties.map((p) => p.id).filter(Boolean);

	if (isAdmin || ownedPropertyIds.length > 0) {
		let inqQuery = supabaseAdmin
			.from('inquiries')
			.select('id, created_at, property_id, name, phone, email, message, status')
			.order('created_at', { ascending: false });

		if (!isAdmin) {
			inqQuery = inqQuery.in('property_id', ownedPropertyIds);
		}

		const { data: inqData, error: inqError } = await inqQuery;
		if (inqError) {
			console.error('Error loading inquiries:', inqError);
			error(500, 'Failed to load inquiries.');
		}
		rawInquiries = inqData || [];
	}

	// 4. Enrich inquiries with property & owner details (double-checking ownership on non-admin)
	const inquiries = [];
	for (const inq of rawInquiries) {
		const prop = propById.get(inq.property_id) || null;
		if (!isAdmin && !canAccessPropertyInquiry(user, prop?.user_id, allowPrivateAccess)) {
			continue;
		}
		const owner = prop?.user_id ? ownerMap.get(prop.user_id) || null : null;
		inquiries.push({
			id: inq.id,
			created_at: inq.created_at,
			property_id: inq.property_id,
			name: inq.name,
			phone: inq.phone,
			email: inq.email,
			message: inq.message || '',
			status: normalizeInquiryStatus(inq.status),
			property: prop
				? {
						id: prop.id,
						msl: prop.msl || 'N/A',
						address: prop.address || 'Real Cariari',
						price: prop.price ?? null,
						rent: prop.rent ?? null,
						photo: prop.photo || null,
						is_active: prop.is_active !== false,
						user_id: prop.user_id || null,
						ownerName: owner?.full_name || prop.contact_realtor || '',
						ownerEmail: owner?.email || ''
					}
				: {
						id: inq.property_id || '',
						msl: 'Unlinked',
						address: 'Listing unavailable',
						price: null,
						rent: null,
						photo: null,
						is_active: false,
						user_id: null,
						ownerName: '',
						ownerEmail: ''
					}
		});
	}

	// 5. Build filter dropdown options only from properties/owners that actually have inquiries
	const inquiryCountByProp = new Map();
	for (const inq of inquiries) {
		if (inq.property_id) {
			inquiryCountByProp.set(inq.property_id, (inquiryCountByProp.get(inq.property_id) || 0) + 1);
		}
	}

	const propertyOptions = accessibleProperties
		.filter((p) => inquiryCountByProp.has(p.id))
		.map((p) => ({
			id: p.id,
			msl: p.msl || 'N/A',
			address: p.address || 'Real Cariari',
			inquiryCount: inquiryCountByProp.get(p.id) || 0
		}))
		.sort((a, b) => a.msl.localeCompare(b.msl));

	const ownerOptions = [];
	if (isAdmin) {
		const ownerCounts = new Map();
		for (const inq of inquiries) {
			const oid = inq.property?.user_id;
			if (oid) ownerCounts.set(oid, (ownerCounts.get(oid) || 0) + 1);
		}
		for (const [oid, count] of ownerCounts.entries()) {
			const u = ownerMap.get(oid);
			ownerOptions.push({
				id: oid,
				label: u?.full_name ? `${u.full_name} (${u.email})` : u?.email || oid,
				role: u?.role || 'unknown',
				inquiryCount: count
			});
		}
		ownerOptions.sort((a, b) => a.label.localeCompare(b.label));
	}

	// 6. Sanitize initial URL query parameters (anti-probing: ignore unowned property IDs/MLS)
	const params = event.url.searchParams;
	const rawStatus = (params.get('status') || 'all').toLowerCase();
	const initialStatus =
		rawStatus === 'all' || VALID_INQUIRY_STATUSES.includes(rawStatus) ? rawStatus : 'all';

	const rawMls = (params.get('mls') || '').trim();
	const rawProperty = (params.get('property') || '').trim();
	let initialProperty = 'all';
	if (rawMls) {
		const byMsl = propByMsl.get(rawMls.toLowerCase());
		if (byMsl?.id) initialProperty = byMsl.id;
	} else if (rawProperty && rawProperty !== 'all') {
		if (propById.has(rawProperty)) {
			initialProperty = rawProperty;
		} else {
			const byMsl = propByMsl.get(rawProperty.toLowerCase());
			if (byMsl?.id) initialProperty = byMsl.id;
		}
	}

	const rawOwner = params.get('owner') || 'all';
	const initialOwner =
		isAdmin && rawOwner !== 'all' && ownerOptions.some((o) => o.id === rawOwner)
			? rawOwner
			: 'all';

	const rawDays = params.get('days') || 'all';
	const initialDays = ['all', '7', '30', '90'].includes(rawDays) ? rawDays : 'all';

	const rawSort = params.get('sort') || 'newest';
	const initialSort = ['newest', 'oldest', 'status', 'msl'].includes(rawSort)
		? rawSort
		: 'newest';

	const rawGroup = params.get('group') || 'list';
	const initialGroup = rawGroup === 'property' ? 'property' : 'list';

	const initialQuery = (params.get('q') || '').slice(0, 120);

	return {
		inquiries,
		counts: countInquiriesByStatus(inquiries),
		propertyOptions,
		ownerOptions,
		role,
		is_admin: isAdmin,
		is_agent: isAgent,
		currentUserId: user.id,
		initialFilters: {
			status: initialStatus,
			propertyId: initialProperty,
			ownerId: initialOwner,
			days: initialDays,
			sort: initialSort,
			group: initialGroup,
			query: initialQuery
		}
	};
}

/**
 * Verifies inquiry existence and caller ownership before mutation.
 * @param {any} supabaseAdmin
 * @param {string} inquiryId
 * @param {Record<string, any>} user
 * @param {boolean} allowPrivateAccess
 */
async function authorizeInquiryMutation(supabaseAdmin, inquiryId, user, allowPrivateAccess) {
	if (!inquiryId || !UUID_PATTERN.test(inquiryId)) {
		return { errorResponse: fail(400, { error: 'Invalid inquiry identifier.' }) };
	}

	const { data: inquiry, error: findErr } = await supabaseAdmin
		.from('inquiries')
		.select('id, property_id, status')
		.eq('id', inquiryId)
		.maybeSingle();

	if (findErr || !inquiry) {
		return { errorResponse: fail(404, { error: 'Inquiry not found.' }) };
	}

	if (getUserRole(user) !== 'admin') {
		const { data: prop } = await supabaseAdmin
			.from('properties')
			.select('id, user_id')
			.eq('id', inquiry.property_id)
			.maybeSingle();

		if (!canAccessPropertyInquiry(user, prop?.user_id, allowPrivateAccess)) {
			return {
				errorResponse: fail(403, {
					error: 'You are not authorized to manage inquiries for this property.'
				})
			};
		}
	}

	return { inquiry };
}

/**
 * Form action to update an inquiry's pipeline status (`new` | `contacted` | `closed`).
 * @param {import('@sveltejs/kit').RequestEvent} event
 * @param {{ adminOnly?: boolean }} [options]
 */
export async function updateInquiryStatusAction(event, { adminOnly = false } = {}) {
	const session = await event.locals.getSession();
	const user = session?.user;
	const isAdmin = Boolean(session?.is_admin);
	const allowPrivateAccess = Boolean(session?.allow_private_access);

	if (!user) return fail(401, { error: 'Authentication required.' });
	if (adminOnly && !isAdmin) return fail(403, { error: 'Administrator access required.' });
	if (!canAccessPropertyManagement(user, allowPrivateAccess)) {
		return fail(403, { error: 'You do not have permission to manage inquiries.' });
	}

	const formData = await event.request.formData();
	const inquiryId = String(formData.get('id') || '').trim();
	const nextStatus = String(formData.get('status') || '').trim().toLowerCase();

	if (!VALID_INQUIRY_STATUSES.includes(nextStatus)) {
		return fail(400, { error: 'Invalid inquiry status.' });
	}

	const supabaseAdmin = getSupabaseAdmin();
	const authCheck = await authorizeInquiryMutation(
		supabaseAdmin,
		inquiryId,
		user,
		allowPrivateAccess
	);
	if (authCheck.errorResponse) return authCheck.errorResponse;

	const { error: updateErr } = await supabaseAdmin
		.from('inquiries')
		.update({ status: nextStatus })
		.eq('id', inquiryId);

	if (updateErr) {
		console.error('Error updating inquiry status:', updateErr);
		return fail(500, { error: 'Failed to update inquiry status.' });
	}

	const label =
		nextStatus === 'contacted' ? 'In Progress' : nextStatus === 'closed' ? 'Closed' : 'New';
	return { success: true, message: `Lead marked as ${label}.` };
}

/**
 * Form action to delete an inquiry (permitted for Admin and owning Agent / allowed Private owner).
 * @param {import('@sveltejs/kit').RequestEvent} event
 * @param {{ adminOnly?: boolean }} [options]
 */
export async function deleteInquiryAction(event, { adminOnly = false } = {}) {
	const session = await event.locals.getSession();
	const user = session?.user;
	const isAdmin = Boolean(session?.is_admin);
	const allowPrivateAccess = Boolean(session?.allow_private_access);

	if (!user) return fail(401, { error: 'Authentication required.' });
	if (adminOnly && !isAdmin) return fail(403, { error: 'Administrator access required.' });
	if (!canAccessPropertyManagement(user, allowPrivateAccess)) {
		return fail(403, { error: 'You do not have permission to manage inquiries.' });
	}

	const formData = await event.request.formData();
	const inquiryId = String(formData.get('id') || '').trim();

	const supabaseAdmin = getSupabaseAdmin();
	const authCheck = await authorizeInquiryMutation(
		supabaseAdmin,
		inquiryId,
		user,
		allowPrivateAccess
	);
	if (authCheck.errorResponse) return authCheck.errorResponse;

	const { error: deleteErr } = await supabaseAdmin
		.from('inquiries')
		.delete()
		.eq('id', inquiryId);

	if (deleteErr) {
		console.error('Error deleting inquiry:', deleteErr);
		return fail(500, { error: 'Failed to delete inquiry.' });
	}

	return { success: true, message: 'Inquiry deleted.' };
}
