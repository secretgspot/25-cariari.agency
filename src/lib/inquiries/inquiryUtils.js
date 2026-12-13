/**
 * Pure utilities for Inquiry & Lead status normalization, filtering, sorting, and grouping.
 * Shared across server loaders, UI components, and unit tests.
 */

export const VALID_INQUIRY_STATUSES = ['new', 'contacted', 'closed'];

export const STATUS_META = {
	new: { label: 'New', badgeText: 'New Lead', order: 0 },
	contacted: { label: 'In Progress', badgeText: 'In Progress', order: 1 },
	closed: { label: 'Closed', badgeText: 'Closed', order: 2 }
};

/**
 * Normalizes raw inquiry status into a known pipeline state.
 * @param {string | null | undefined} status
 * @returns {'new' | 'contacted' | 'closed'}
 */
export function normalizeInquiryStatus(status) {
	const value = String(status || '').trim().toLowerCase();
	if (value === 'contacted' || value === 'closed') return value;
	return 'new';
}

/**
 * Computes status counts across an inquiry array.
 * @param {Array<Record<string, any>>} inquiries
 * @returns {{ all: number, new: number, contacted: number, closed: number }}
 */
export function countInquiriesByStatus(inquiries = []) {
	const counts = { all: inquiries.length, new: 0, contacted: 0, closed: 0 };
	for (const inq of inquiries) {
		const status = normalizeInquiryStatus(inq?.status);
		counts[status] += 1;
	}
	return counts;
}

/**
 * Filters and sorts inquiries based on UI/URL criteria.
 * @param {Array<Record<string, any>>} inquiries
 * @param {{
 *   status?: string,
 *   propertyId?: string,
 *   ownerId?: string,
 *   days?: string | number,
 *   query?: string,
 *   sort?: string,
 *   nowMs?: number
 * }} [options]
 * @returns {Array<Record<string, any>>}
 */
export function filterAndSortInquiries(inquiries = [], options = {}) {
	const {
		status = 'all',
		propertyId = 'all',
		ownerId = 'all',
		days = 'all',
		query = '',
		sort = 'newest',
		nowMs = Date.now()
	} = options;

	const normalizedStatus = String(status || 'all').toLowerCase();
	const trimmedQuery = String(query || '').trim().toLowerCase();
	const daysNum = days === 'all' || days === '' || days === null ? null : Number(days);
	const cutoffMs =
		Number.isFinite(daysNum) && daysNum > 0 ? nowMs - daysNum * 24 * 60 * 60 * 1000 : null;

	const filtered = inquiries.filter((inq) => {
		const inqStatus = normalizeInquiryStatus(inq.status);
		if (normalizedStatus !== 'all' && inqStatus !== normalizedStatus) {
			return false;
		}

		if (propertyId && propertyId !== 'all' && inq.property_id !== propertyId) {
			return false;
		}

		if (ownerId && ownerId !== 'all' && inq.property?.user_id !== ownerId) {
			return false;
		}

		if (cutoffMs !== null) {
			const createdMs = new Date(inq.created_at || 0).getTime();
			if (!Number.isFinite(createdMs) || createdMs < cutoffMs) {
				return false;
			}
		}

		if (trimmedQuery) {
			const haystack = [
				inq.name,
				inq.email,
				inq.phone,
				inq.message,
				inq.property?.msl,
				inq.property?.address,
				inq.property?.ownerName,
				inq.property?.ownerEmail
			]
				.filter(Boolean)
				.join(' ')
				.toLowerCase();

			if (!haystack.includes(trimmedQuery)) {
				return false;
			}
		}

		return true;
	});

	const sorted = [...filtered];
	sorted.sort((a, b) => {
		const timeA = new Date(a.created_at || 0).getTime();
		const timeB = new Date(b.created_at || 0).getTime();

		if (sort === 'oldest') {
			return timeA - timeB;
		}

		if (sort === 'status') {
			const orderA = STATUS_META[normalizeInquiryStatus(a.status)].order;
			const orderB = STATUS_META[normalizeInquiryStatus(b.status)].order;
			if (orderA !== orderB) return orderA - orderB;
			return timeB - timeA;
		}

		if (sort === 'msl') {
			const mslA = (a.property?.msl || '').toLowerCase();
			const mslB = (b.property?.msl || '').toLowerCase();
			const cmp = mslA.localeCompare(mslB);
			if (cmp !== 0) return cmp;
			return timeB - timeA;
		}

		// Default: newest first
		return timeB - timeA;
	});

	return sorted;
}

/**
 * Groups an already-filtered/sorted list of inquiries by property_id.
 * Preserves group ordering based on first appearance (or new-lead count/newest).
 * @param {Array<Record<string, any>>} inquiries
 * @returns {Array<{
 *   propertyId: string,
 *   property: Record<string, any>,
 *   inquiries: Array<Record<string, any>>,
 *   counts: { all: number, new: number, contacted: number, closed: number }
 * }>}
 */
export function groupInquiriesByProperty(inquiries = []) {
	const groups = new Map();

	for (const inq of inquiries) {
		const key = inq.property_id || 'unlinked';
		if (!groups.has(key)) {
			groups.set(key, {
				propertyId: key,
				property: inq.property || {
					id: key,
					msl: 'Unlinked',
					address: 'Listing unavailable',
					photo: null,
					price: null,
					rent: null
				},
				inquiries: [],
				counts: { all: 0, new: 0, contacted: 0, closed: 0 }
			});
		}
		const group = groups.get(key);
		group.inquiries.push(inq);
		group.counts.all += 1;
		group.counts[normalizeInquiryStatus(inq.status)] += 1;
	}

	return Array.from(groups.values());
}
