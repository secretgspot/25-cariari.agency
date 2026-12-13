import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
	isMaintenanceExemptPath,
	isMachineEndpoint,
	evaluateMaintenanceRequest
} from './maintenance.js';

describe('Maintenance Mode Helpers', () => {
	test('isMaintenanceExemptPath allows only /login and /logout routes', () => {
		assert.equal(isMaintenanceExemptPath('/login'), true);
		assert.equal(isMaintenanceExemptPath('/login?redirectTo=/admin'), true);
		assert.equal(isMaintenanceExemptPath('/logout'), true);

		assert.equal(isMaintenanceExemptPath('/'), false);
		assert.equal(isMaintenanceExemptPath('/properties'), false);
		assert.equal(isMaintenanceExemptPath('/admin/settings'), false);
		assert.equal(isMaintenanceExemptPath('/api/properties'), false);
	});

	test('isMachineEndpoint identifies API and sitemap endpoints', () => {
		assert.equal(isMachineEndpoint('/api'), true);
		assert.equal(isMachineEndpoint('/api/properties'), true);
		assert.equal(isMachineEndpoint('/sitemap.xml'), true);
		assert.equal(isMachineEndpoint('/properties'), false);
		assert.equal(isMachineEndpoint('/'), false);
	});

	test('evaluateMaintenanceRequest allows everything when maintenanceMode is off or caller is admin', () => {
		assert.deepEqual(
			evaluateMaintenanceRequest({
				maintenanceMode: false,
				isAdmin: false,
				pathname: '/',
				method: 'GET'
			}),
			{ blocked: false, immediate503: false, rewriteHtmlStatus503: false }
		);

		assert.deepEqual(
			evaluateMaintenanceRequest({
				maintenanceMode: true,
				isAdmin: true,
				pathname: '/api/properties',
				method: 'POST'
			}),
			{ blocked: false, immediate503: false, rewriteHtmlStatus503: false }
		);
	});

	test('evaluateMaintenanceRequest permits /login and /logout even during maintenance', () => {
		assert.deepEqual(
			evaluateMaintenanceRequest({
				maintenanceMode: true,
				isAdmin: false,
				pathname: '/login',
				method: 'POST'
			}),
			{ blocked: false, immediate503: false, rewriteHtmlStatus503: false }
		);

		assert.deepEqual(
			evaluateMaintenanceRequest({
				maintenanceMode: true,
				isAdmin: false,
				pathname: '/logout',
				method: 'POST'
			}),
			{ blocked: false, immediate503: false, rewriteHtmlStatus503: false }
		);
	});

	test('evaluateMaintenanceRequest blocks non-admin pages, __data.json, APIs, and POST forms appropriately', () => {
		// HTML page load gets MaintenanceScreen + HTTP 503 status rewrite
		assert.deepEqual(
			evaluateMaintenanceRequest({
				maintenanceMode: true,
				isAdmin: false,
				pathname: '/properties',
				method: 'GET'
			}),
			{ blocked: true, immediate503: false, rewriteHtmlStatus503: true }
		);

		// SvelteKit data request resolves maintenanceBlocked=true without breaking JSON fetch
		assert.deepEqual(
			evaluateMaintenanceRequest({
				maintenanceMode: true,
				isAdmin: false,
				pathname: '/properties/__data.json',
				method: 'GET'
			}),
			{ blocked: true, immediate503: false, rewriteHtmlStatus503: false }
		);

		// API, sitemap, and non-exempt POST requests get immediate 503
		assert.deepEqual(
			evaluateMaintenanceRequest({
				maintenanceMode: true,
				isAdmin: false,
				pathname: '/api/properties',
				method: 'GET'
			}),
			{ blocked: true, immediate503: true, rewriteHtmlStatus503: false }
		);

		assert.deepEqual(
			evaluateMaintenanceRequest({
				maintenanceMode: true,
				isAdmin: false,
				pathname: '/sitemap.xml',
				method: 'GET'
			}),
			{ blocked: true, immediate503: true, rewriteHtmlStatus503: false }
		);

		assert.deepEqual(
			evaluateMaintenanceRequest({
				maintenanceMode: true,
				isAdmin: false,
				pathname: '/about',
				method: 'POST'
			}),
			{ blocked: true, immediate503: true, rewriteHtmlStatus503: false }
		);
	});
});
