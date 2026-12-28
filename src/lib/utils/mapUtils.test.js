import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
	DEFAULT_MAP_CENTER,
	DEFAULT_MAP_BOUNDS,
	resolveSiteMapConfig,
	applyBoundsHandleDrag,
	centerBoxAroundPoint,
	boundsFromViewport,
	isPointInBounds,
	getBoundsHandlePositions,
	buildBoundsPolygonGeoJson,
	formatBoxDimensions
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

describe('visual bounds picker helpers', () => {
	const sampleBox = { swLat: 9.96, swLng: -84.18, neLat: 9.99, neLng: -84.14 };

	it('applyBoundsHandleDrag updates only the dragged sides and prevents inverted bounds', () => {
		const draggedNe = applyBoundsHandleDrag(sampleBox, 'ne', { lat: 10.02, lng: -84.1 });
		assert.deepEqual(draggedNe, { swLat: 9.96, swLng: -84.18, neLat: 10.02, neLng: -84.1 });

		const clampedSw = applyBoundsHandleDrag(sampleBox, 'sw', { lat: 10.5, lng: -84.0 }, 0.001);
		assert.equal(clampedSw.swLat < clampedSw.neLat, true);
		assert.equal(clampedSw.swLng < clampedSw.neLng, true);
		assert.equal(clampedSw.neLat, 9.99);
		assert.equal(clampedSw.neLng, -84.14);

		const draggedNorth = applyBoundsHandleDrag(sampleBox, 'n', { lat: 10.0, lng: -84.12 });
		assert.equal(draggedNorth.neLat, 10.0);
		assert.equal(draggedNorth.neLng, -84.14);
	});

	it('centerBoxAroundPoint preserves box size around a new center', () => {
		const centered = centerBoxAroundPoint({ lat: 10.5, lng: -85.0 }, sampleBox);
		assert.equal(centered.neLat - centered.swLat > 0.029, true);
		assert.equal(centered.neLng - centered.swLng > 0.039, true);
		assert.equal(Math.abs((centered.swLat + centered.neLat) / 2 - 10.5) < 1e-4, true);
		assert.equal(Math.abs((centered.swLng + centered.neLng) / 2 - -85.0) < 1e-4, true);
	});

	it('boundsFromViewport insets viewport bounds and centers inside', () => {
		const res = boundsFromViewport({ swLat: 10.0, swLng: -85.0, neLat: 11.0, neLng: -84.0 }, 0.2);
		assert.deepEqual(res.center, { lat: 10.5, lng: -84.5 });
		assert.equal(res.bounds.swLat, 10.2);
		assert.equal(res.bounds.neLat, 10.8);
		assert.equal(res.bounds.swLng, -84.8);
		assert.equal(res.bounds.neLng, -84.2);
	});

	it('isPointInBounds, handle positions, geojson polygon, and dimensions work consistently', () => {
		assert.equal(isPointInBounds({ lat: 9.975, lng: -84.16 }, sampleBox), true);
		assert.equal(isPointInBounds({ lat: 10.5, lng: -84.16 }, sampleBox), false);

		const handles = getBoundsHandlePositions(sampleBox);
		assert.deepEqual(handles.nw, { lat: 9.99, lng: -84.18 });
		assert.deepEqual(handles.s, { lat: 9.96, lng: -84.16 });

		const fc = buildBoundsPolygonGeoJson(sampleBox);
		assert.equal(fc.features[0].geometry.coordinates[0].length, 5);
		assert.match(formatBoxDimensions(sampleBox), /km × .*km/);
	});
});
