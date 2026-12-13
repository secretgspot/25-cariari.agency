/**
 * Pure maintenance-mode routing and gating helpers.
 */

const EXEMPT_PREFIXES = ['/login', '/logout'];

/**
 * Returns true if the pathname must remain reachable during maintenance mode
 * so administrators can sign in or sign out.
 * @param {string} pathname
 * @returns {boolean}
 */
export function isMaintenanceExemptPath(pathname = '/') {
	const normalized = String(pathname || '/').split('?')[0];
	return EXEMPT_PREFIXES.some(
		(prefix) => normalized === prefix || normalized.startsWith(`${prefix}/`)
	);
}

/**
 * Returns true for API or machine-readable endpoints that should receive an immediate 503.
 * @param {string} pathname
 * @returns {boolean}
 */
export function isMachineEndpoint(pathname = '/') {
	const normalized = String(pathname || '/');
	return (
		normalized === '/api' ||
		normalized.startsWith('/api/') ||
		normalized === '/sitemap.xml'
	);
}

/**
 * Determines how a request should be handled when `maintenance_mode` is evaluated.
 * @param {{
 *   maintenanceMode: boolean,
 *   isAdmin: boolean,
 *   pathname: string,
 *   method?: string
 * }} params
 * @returns {{
 *   blocked: boolean,
 *   immediate503: boolean,
 *   rewriteHtmlStatus503: boolean
 * }}
 */
export function evaluateMaintenanceRequest({
	maintenanceMode,
	isAdmin,
	pathname,
	method = 'GET'
}) {
	if (!maintenanceMode || isAdmin || isMaintenanceExemptPath(pathname)) {
		return {
			blocked: false,
			immediate503: false,
			rewriteHtmlStatus503: false
		};
	}

	const upperMethod = String(method || 'GET').toUpperCase();
	const isDataRequest = String(pathname || '').endsWith('/__data.json');
	const immediate503 =
		isMachineEndpoint(pathname) || (upperMethod !== 'GET' && upperMethod !== 'HEAD');

	return {
		blocked: true,
		immediate503,
		rewriteHtmlStatus503: !immediate503 && !isDataRequest
	};
}
