import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
	getUserRole,
	isUserSuspended,
	isAgentOrAdmin,
	canAccessPropertyManagement,
	canAccessPropertyInquiry,
	evaluateLoginAccess
} from './accessControl.js';

describe('Access Control & Role Helpers', () => {
	const adminUser = { id: '1', app_metadata: { claims_admin: true } };
	const agentUser = { id: '2', app_metadata: { claims_agent: true } };
	const privateUser = { id: '3', app_metadata: {} };
	const suspendedAgent = {
		id: '4',
		app_metadata: { claims_agent: true },
		banned_until: '2099-01-01T00:00:00Z'
	};
	const expiredBanUser = {
		id: '5',
		app_metadata: { claims_agent: true },
		banned_until: '2020-01-01T00:00:00Z'
	};

	test('getUserRole resolves admin, agent, private, and anon', () => {
		assert.equal(getUserRole(null), 'anon');
		assert.equal(getUserRole(adminUser), 'admin');
		assert.equal(getUserRole(agentUser), 'agent');
		assert.equal(getUserRole(privateUser), 'private');
	});

	test('isUserSuspended checks banned_until against current time', () => {
		const now = new Date('2026-11-29T12:00:00Z');
		assert.equal(isUserSuspended(agentUser, now), false);
		assert.equal(isUserSuspended(suspendedAgent, now), true);
		assert.equal(isUserSuspended(expiredBanUser, now), false);
	});

	test('isAgentOrAdmin returns true only for admin and agent roles', () => {
		assert.equal(isAgentOrAdmin(adminUser), true);
		assert.equal(isAgentOrAdmin(agentUser), true);
		assert.equal(isAgentOrAdmin(privateUser), false);
		assert.equal(isAgentOrAdmin(null), false);
	});

	test('canAccessPropertyManagement enforces private access toggle and suspension', () => {
		// When private access is ON
		assert.equal(canAccessPropertyManagement(adminUser, true), true);
		assert.equal(canAccessPropertyManagement(agentUser, true), true);
		assert.equal(canAccessPropertyManagement(privateUser, true), true);
		assert.equal(canAccessPropertyManagement(suspendedAgent, true), false);
		assert.equal(canAccessPropertyManagement(null, true), false);

		// When private access is OFF (Exclusive Agency Mode)
		assert.equal(canAccessPropertyManagement(adminUser, false), true);
		assert.equal(canAccessPropertyManagement(agentUser, false), true);
		assert.equal(canAccessPropertyManagement(privateUser, false), false);
		assert.equal(canAccessPropertyManagement(null, false), false);
	});

	test('evaluateLoginAccess enforces private access switch and blocks suspended users', () => {
		// Public mode ON
		assert.deepEqual(evaluateLoginAccess(null, true), { allowed: true, shouldCreateUser: true });
		assert.deepEqual(evaluateLoginAccess(privateUser, true), {
			allowed: true,
			shouldCreateUser: true
		});
		assert.equal(evaluateLoginAccess(suspendedAgent, true).allowed, false);

		// Exclusive Agency mode OFF
		assert.deepEqual(evaluateLoginAccess(adminUser, false), {
			allowed: true,
			shouldCreateUser: false
		});
		assert.deepEqual(evaluateLoginAccess(agentUser, false), {
			allowed: true,
			shouldCreateUser: false
		});
		assert.equal(evaluateLoginAccess(privateUser, false).allowed, false);
		assert.equal(evaluateLoginAccess(null, false).allowed, false);
		assert.equal(evaluateLoginAccess(suspendedAgent, false).allowed, false);
	});

	test('canAccessPropertyInquiry enforces admin-all and owner-only anti-poaching rules', () => {
		// Admin accesses any property's inquiries regardless of owner or private toggle
		assert.equal(canAccessPropertyInquiry(adminUser, '2', false), true);
		assert.equal(canAccessPropertyInquiry(adminUser, '999', false), true);
		assert.equal(canAccessPropertyInquiry(adminUser, null, false), true);

		// Agent accesses only their own properties' inquiries
		assert.equal(canAccessPropertyInquiry(agentUser, '2', false), true);
		assert.equal(canAccessPropertyInquiry(agentUser, '3', false), false);
		assert.equal(canAccessPropertyInquiry(agentUser, null, true), false);

		// Suspended agent blocked even on own property
		assert.equal(canAccessPropertyInquiry(suspendedAgent, '4', true), false);

		// Private user matches property management rules: own properties when enabled, blocked when disabled
		assert.equal(canAccessPropertyInquiry(privateUser, '3', true), true);
		assert.equal(canAccessPropertyInquiry(privateUser, '2', true), false);
		assert.equal(canAccessPropertyInquiry(privateUser, '3', false), false);

		// Anon blocked
		assert.equal(canAccessPropertyInquiry(null, '2', true), false);
	});
});
