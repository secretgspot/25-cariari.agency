import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
	DEFAULT_MAP_CENTER,
	DEFAULT_MAP_BOUNDS,
	resolveSiteMapConfig
} from './mapUtils.js';

describe('resolveSiteMapConfig', () => {
	it('returns default center and bounds when siteSettings is omitted', () => {
		const cfg = resolveSiteMapConfig(null);
		assert.deepEqual(cfg.center, DEFAULT_MAP_CENTER);
		assert.deepEqual(cfg.bounds, DEFAULT_MAP_BOUNDS);
		assert.equal(cfg.boundsEnabled, true);
	});

	it('respects custom center and bounds when valid, and disables bounds when toggled off', () => {
		const open = resolveSiteMapConfig({
			map_center_lat: 10.0,
			map_center_lng: -84.2,
			map_bounds_enabled: false
		});
		assert.deepEqual(open.center, { lat: 10.0, lng: -84.2 });
		assert.deepEqual(open.centerLngLat, [-84.2, 10.0]);
		assert.equal(open.boundsEnabled, false);
		assert.equal(open.bounds, null);

		const customBounded = resolveSiteMapConfig({
			map_center_lat: 10.0,
			map_center_lng: -84.2,
			map_bounds_enabled: true,
			map_bounds_sw_lat: 9.5,
			map_bounds_sw_lng: -84.5,
			map_bounds_ne_lat: 10.5,
			map_bounds_ne_lng: -83.9
		});
		assert.deepEqual(customBounded.bounds, [
			[-84.5, 9.5],
			[-83.9, 10.5]
		]);
	});

	it('falls back to default bounds if SW/NE bounds are inverted or non-finite', () => {
		const cfg = resolveSiteMapConfig({
			map_center_lat: 'bad',
			map_center_lng: -84.2,
			map_bounds_enabled: true,
			map_bounds_sw_lat: 11,
			map_bounds_sw_lng: -84,
			map_bounds_ne_lat: 10,
			map_bounds_ne_lng: -83
		});
		assert.deepEqual(cfg.center, DEFAULT_MAP_CENTER);
		assert.deepEqual(cfg.bounds, DEFAULT_MAP_BOUNDS);
	});
});
