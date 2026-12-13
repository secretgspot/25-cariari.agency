/**
 * Role and Private-Access Control Helpers
 * Pure functions + server query helpers for admin/agent/private authorization.
 */

/**
 * Resolves a Supabase user's role from app_metadata claims.
 * @param {Record<string, any> | null | undefined} user
 * @returns {'admin' | 'agent' | 'private' | 'anon'}
 */
export function getUserRole(user) {
	if (!user) return 'anon';
	if (user.app_metadata?.claims_admin) return 'admin';
	if (user.app_metadata?.claims_agent) return 'agent';
	return 'private';
}

/**
 * Checks whether a Supabase auth user is currently suspended/banned.
 * @param {Record<string, any> | null | undefined} user
 * @param {Date} [now]
 * @returns {boolean}
 */
export function isUserSuspended(user, now = new Date()) {
	if (!user?.banned_until) return false;
	const bannedUntil = new Date(user.banned_until).getTime();
	return Number.isFinite(bannedUntil) && bannedUntil > now.getTime();
}

/**
 * Returns true if the user has either admin or agent claims.
 * @param {Record<string, any> | null | undefined} user
 * @returns {boolean}
 */
export function isAgentOrAdmin(user) {
	const role = getUserRole(user);
	return role === 'admin' || role === 'agent';
}

/**
 * Determines whether an authenticated user can access property creation/editing.
 * Admins & Agents always have access (unless suspended).
 * Private users have access only when allowPrivateAccess is true.
 * @param {Record<string, any> | null | undefined} user
 * @param {boolean} allowPrivateAccess
 * @returns {boolean}
 */
export function canAccessPropertyManagement(user, allowPrivateAccess) {
	if (!user || isUserSuspended(user)) return false;
	if (isAgentOrAdmin(user)) return true;
	return Boolean(allowPrivateAccess);
}

/**
 * Determines whether a user can view/manage inquiries for a property owned by `propertyUserId`.
 * - Admins can access inquiries across all listings.
 * - Agents and allowed Private users can only access inquiries on properties they own.
 * @param {Record<string, any> | null | undefined} user
 * @param {string | null | undefined} propertyUserId
 * @param {boolean} allowPrivateAccess
 * @returns {boolean}
 */
export function canAccessPropertyInquiry(user, propertyUserId, allowPrivateAccess) {
	if (!canAccessPropertyManagement(user, allowPrivateAccess)) return false;
	if (getUserRole(user) === 'admin') return true;
	return Boolean(user?.id && propertyUserId && user.id === propertyUserId);
}

/**
 * Evaluates whether an email is allowed to request an OTP login code.
 * @param {Record<string, any> | null | undefined} existingUser
 * @param {boolean} allowPrivateAccess
 * @returns {{ allowed: boolean, shouldCreateUser?: boolean, reason?: string }}
 */
export function evaluateLoginAccess(existingUser, allowPrivateAccess) {
	if (existingUser && isUserSuspended(existingUser)) {
		return {
			allowed: false,
			reason: 'This account has been suspended. Please contact an administrator.'
		};
	}

	if (allowPrivateAccess) {
		return { allowed: true, shouldCreateUser: true };
	}

	if (existingUser && isAgentOrAdmin(existingUser)) {
		return { allowed: true, shouldCreateUser: false };
	}

	return {
		allowed: false,
		reason: 'Private login and registration are currently disabled. Only agency agents and administrators can sign in.'
	};
}

/**
 * Fetches `site_settings.enable_registration` (used as Allow Private / Anon Login & Posting).
 * Defaults to true if the row is missing or cannot be read.
 * @param {any} supabase
 * @returns {Promise<boolean>}
 */
export async function getAllowPrivateAccess(supabase) {
	try {
		const { data, error } = await supabase
			.from('site_settings')
			.select('enable_registration')
			.eq('id', 1)
			.maybeSingle();

		if (error || !data) return true;
		return data.enable_registration ?? true;
	} catch {
		return true;
	}
}

/**
 * Lists all auth users via Supabase Admin API (paginates automatically).
 * @param {any} supabaseAdmin
 * @returns {Promise<Array<Record<string, any>>>}
 */
export async function listAllAuthUsers(supabaseAdmin) {
	const users = [];
	let page = 1;
	const perPage = 1000;

	while (true) {
		const { data, error } = await supabaseAdmin.auth.admin.listUsers({ page, perPage });
		if (error) throw error;
		const batch = data?.users || [];
		users.push(...batch);
		if (batch.length < perPage) break;
		page += 1;
	}

	return users;
}

/**
 * Finds an auth user by email (case-insensitive) via Supabase Admin API.
 * @param {any} supabaseAdmin
 * @param {string} email
 * @returns {Promise<Record<string, any> | null>}
 */
export async function findAuthUserByEmail(supabaseAdmin, email) {
	const target = String(email || '').trim().toLowerCase();
	if (!target) return null;
	const users = await listAllAuthUsers(supabaseAdmin);
	return users.find((u) => (u.email || '').toLowerCase() === target) || null;
}
