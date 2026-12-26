import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeHttpUrl } from './validators.js';

describe('normalizeHttpUrl', () => {
	it('returns empty string for empty or unsafe URLs', () => {
		assert.equal(normalizeHttpUrl(''), '');
		assert.equal(normalizeHttpUrl('   '), '');
		assert.equal(normalizeHttpUrl('javascript:alert(1)'), '');
		assert.equal(normalizeHttpUrl('data:text/html,hi'), '');
		assert.equal(normalizeHttpUrl('not-a-domain'), '');
	});

	it('normalizes valid http and https URLs and adds https scheme when omitted', () => {
		assert.equal(
			normalizeHttpUrl('https://instagram.com/cariariagency'),
			'https://instagram.com/cariariagency'
		);
		assert.equal(
			normalizeHttpUrl('http://facebook.com/cariariagency'),
			'http://facebook.com/cariariagency'
		);
		assert.equal(
			normalizeHttpUrl('linkedin.com/company/cariariagency'),
			'https://linkedin.com/company/cariariagency'
		);
	});
});
