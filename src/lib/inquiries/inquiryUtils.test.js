import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
	normalizeInquiryStatus,
	countInquiriesByStatus,
	filterAndSortInquiries,
	groupInquiriesByProperty
} from './inquiryUtils.js';

describe('Inquiry Utilities (filtering, sorting, grouping)', () => {
	const nowMs = new Date('2026-12-13T12:00:00Z').getTime();

	const sample = [
		{
			id: 'inq-1',
			created_at: '2026-12-12T10:00:00Z', // 1 day ago
			property_id: 'prop-a',
			name: 'Alice Buyer',
			email: 'alice@example.com',
			phone: '8888-1111',
			message: 'Interested in touring CR-131 this weekend.',
			status: 'new',
			property: { id: 'prop-a', msl: 'CR-131', address: 'Lot 12', user_id: 'agent-1' }
		},
		{
			id: 'inq-2',
			created_at: '2026-12-01T10:00:00Z', // 12 days ago
			property_id: 'prop-b',
			name: 'Bob Investor',
			email: 'bob@example.com',
			phone: '8888-2222',
			message: 'Can you share HOA details?',
			status: 'contacted',
			property: { id: 'prop-b', msl: 'CR-067', address: 'J7', user_id: 'agent-2' }
		},
		{
			id: 'inq-3',
			created_at: '2026-08-01T10:00:00Z', // > 90 days ago
			property_id: 'prop-a',
			name: 'Carlos Renter',
			email: 'carlos@example.com',
			phone: '8888-3333',
			message: 'Long term lease inquiry',
			status: 'closed',
			property: { id: 'prop-a', msl: 'CR-131', address: 'Lot 12', user_id: 'agent-1' }
		}
	];

	test('normalizeInquiryStatus defaults unknown values to new', () => {
		assert.equal(normalizeInquiryStatus('new'), 'new');
		assert.equal(normalizeInquiryStatus('CONTACTED'), 'contacted');
		assert.equal(normalizeInquiryStatus('closed'), 'closed');
		assert.equal(normalizeInquiryStatus('unexpected'), 'new');
		assert.equal(normalizeInquiryStatus(null), 'new');
	});

	test('countInquiriesByStatus computes totals across statuses', () => {
		assert.deepEqual(countInquiriesByStatus(sample), {
			all: 3,
			new: 1,
			contacted: 1,
			closed: 1
		});
	});

	test('filterAndSortInquiries filters by status, property, owner, timeframe, and query', () => {
		const onlyNew = filterAndSortInquiries(sample, { status: 'new', nowMs });
		assert.deepEqual(
			onlyNew.map((i) => i.id),
			['inq-1']
		);

		const forPropA = filterAndSortInquiries(sample, { propertyId: 'prop-a', nowMs });
		assert.deepEqual(
			forPropA.map((i) => i.id),
			['inq-1', 'inq-3']
		);

		const forAgent2 = filterAndSortInquiries(sample, { ownerId: 'agent-2', nowMs });
		assert.deepEqual(
			forAgent2.map((i) => i.id),
			['inq-2']
		);

		const last30Days = filterAndSortInquiries(sample, { days: '30', nowMs });
		assert.deepEqual(
			last30Days.map((i) => i.id),
			['inq-1', 'inq-2']
		);

		const bySearch = filterAndSortInquiries(sample, { query: 'hoa', nowMs });
		assert.deepEqual(
			bySearch.map((i) => i.id),
			['inq-2']
		);
	});

	test('filterAndSortInquiries supports oldest, status, and msl sorting', () => {
		const oldest = filterAndSortInquiries(sample, { sort: 'oldest', nowMs });
		assert.deepEqual(
			oldest.map((i) => i.id),
			['inq-3', 'inq-2', 'inq-1']
		);

		const byMsl = filterAndSortInquiries(sample, { sort: 'msl', nowMs });
		assert.deepEqual(
			byMsl.map((i) => i.id),
			['inq-2', 'inq-1', 'inq-3']
		);
	});

	test('groupInquiriesByProperty groups leads and aggregates per-listing counts', () => {
		const groups = groupInquiriesByProperty(sample);
		assert.equal(groups.length, 2);
		assert.equal(groups[0].property.msl, 'CR-131');
		assert.deepEqual(groups[0].counts, { all: 2, new: 1, contacted: 0, closed: 1 });
		assert.equal(groups[1].property.msl, 'CR-067');
		assert.deepEqual(groups[1].counts, { all: 1, new: 0, contacted: 1, closed: 0 });
	});
});
