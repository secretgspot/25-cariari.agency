import { isEmpty } from './validators.js';

const DAY_IN_MS = 24 * 60 * 60 * 1000;
export const PROPERTY_FRESHNESS_DAYS = 30;
const MARKER_COLORS = {
	sale: { fresh: '#67F5A5', base: '#14AE5C' },
	rent: { fresh: '#FFD166', base: '#E5A000' },
	unknown: '#6B7280',
};

function interpolateHexColor(start, end, progress) {
	const channels = [1, 3, 5].map((index) => {
		const startValue = Number.parseInt(start.slice(index, index + 2), 16);
		const endValue = Number.parseInt(end.slice(index, index + 2), 16);
		return Math.round(startValue + (endValue - startValue) * progress)
			.toString(16)
			.padStart(2, '0');
	});

	return `#${channels.join('')}`;
}

/**
 * Returns whether a listing is within its first 30 days on the market.
 * @param {string} createdAt - The property's database creation timestamp.
 * @param {number} [now] - Current time in milliseconds, useful for deterministic checks.
 * @returns {boolean}
 */
export const isFreshProperty = (createdAt, now = Date.now()) => {
	const createdTime = typeof createdAt === 'string' ? Date.parse(createdAt) : Number.NaN;
	return Number.isFinite(createdTime) && now - createdTime < PROPERTY_FRESHNESS_DAYS * DAY_IN_MS;
};

/**
 * Returns a color-only marker background, fading new listings to their base colors over 30 days.
 * @param {string|string[]} propertyFor - The property's listing type(s).
 * @param {string} createdAt - The property's database creation timestamp.
 * @param {number} [now] - Current time in milliseconds, useful for deterministic checks.
 * @returns {string} A CSS color or split-color background.
 */
export const getPropertyMarkerBackground = (propertyFor, createdAt, now = Date.now()) => {
	const { sale, rent, hasSale, hasRent } = getPropertyMarkerColors(propertyFor, createdAt, now);

	if (!hasSale && !hasRent) return MARKER_COLORS.unknown;
	if (hasSale && hasRent) return `linear-gradient(90deg, ${sale} 50%, ${rent} 50%)`;
	return hasSale ? sale : rent;
};

/**
 * Returns the freshness-adjusted sale and rent colors for a listing marker.
 * @param {string|string[]} propertyFor - The property's listing type(s).
 * @param {string} createdAt - The property's database creation timestamp.
 * @param {number} [now] - Current time in milliseconds, useful for deterministic checks.
 * @returns {{sale: string, rent: string, hasSale: boolean, hasRent: boolean}}
 */
export const getPropertyMarkerColors = (propertyFor, createdAt, now = Date.now()) => {
	const types = Array.isArray(propertyFor)
		? propertyFor
		: typeof propertyFor === 'string'
			? propertyFor.split(',').map((type) => type.trim())
			: [];
	const hasSale = types.includes('Sale');
	const hasRent = types.includes('Rent');

	const createdTime = typeof createdAt === 'string' ? Date.parse(createdAt) : Number.NaN;
	const age = Number.isFinite(createdTime)
		? Math.max(0, now - createdTime)
		: PROPERTY_FRESHNESS_DAYS * DAY_IN_MS;
	const progress = Math.min(1, age / (PROPERTY_FRESHNESS_DAYS * DAY_IN_MS));
	const getColor = ({ fresh, base }) => interpolateHexColor(fresh, base, progress);

	return {
		sale: getColor(MARKER_COLORS.sale),
		rent: getColor(MARKER_COLORS.rent),
		hasSale,
		hasRent,
	};
};

/**
 * Validates if a marker object has valid and active location data.
 * @param {object} marker - The marker object to validate.
 * @returns {boolean} - True if the marker is valid, false otherwise.
 */
export const isValidMarker = (marker) => {
	return (
		marker &&
		typeof marker === 'object' &&
		marker.id &&
		marker.location &&
		!isEmpty(marker.location.lat) &&
		!isEmpty(marker.location.lng) &&
		!isNaN(Number(marker.location.lat)) &&
		!isNaN(Number(marker.location.lng)) &&
		marker.is_active === true
	);
};

/**
 * Converts property_for to a valid icon name.
 * @param {string|string[]} propertyFor - The property_for value(s).
 * @returns {string} - The generated icon name.
 */
export const getPropertyIconName = (propertyFor) => {
	try {
		if (Array.isArray(propertyFor)) {
			return propertyFor.join('_').replace(/[^a-zA-Z0-9_]/g, '_');
		} else if (typeof propertyFor === 'string') {
			return propertyFor.replace(/[^a-zA-Z0-9_]/g, '_');
		} else {
			return 'default';
		}
	} catch (error) {
		console.error('Error getting property icon name:', error);
		return 'default';
	}
};

/**
 * Validates if a position object has valid latitude and longitude.
 * @param {object} pos - The position object to validate.
 * @returns {boolean} - True if the position is valid, false otherwise.
 */
export const isValidPosition = (pos) =>
	pos &&
	typeof pos === 'object' &&
	!isEmpty(pos.lat) &&
	!isEmpty(pos.lng) &&
	!isNaN(Number(pos.lat)) &&
	!isNaN(Number(pos.lng)) &&
	Math.abs(Number(pos.lat)) <= 90 &&
	Math.abs(Number(pos.lng)) <= 180;

/**
 * Normalizes a position input into a {lat, lng} object.
 * @param {object|number[]} pos - The position input.
 * @returns {{lat: number, lng: number}|null} - Normalized position or null if invalid.
 */
export const normalizePosition = (pos) => {
	if (!pos) return null;
	try {
		if (Array.isArray(pos) && pos.length >= 2) {
			return { lat: Number(pos[0]), lng: Number(pos[1]) };
		}
		if (typeof pos === 'object' && pos.lat !== undefined && pos.lng !== undefined) {
			return { lat: Number(pos.lat), lng: Number(pos.lng) };
		}
		return null;
	} catch (error) {
		console.error('Error normalizing position:', error);
		return null;
	}
};


/**
 * Checks if a marker matches the currently selected identifier (id or MSL).
 * @param {string} id - Property ID.
 * @param {string} [msl] - Property MSL code.
 * @param {string|null} selected - Currently selected identifier.
 * @returns {boolean}
 */
export const isMarkerSelected = (id, msl, selected) => {
	if (!selected) return false;
	const sel = String(selected).toLowerCase();
	return id === selected || (msl && msl.toLowerCase() === sel);
};

export const DEFAULT_MAP_CENTER = { lat: 9.97088, lng: -84.16046 };
export const DEFAULT_MAP_BOUNDS = [
	[-84.1789, 9.962],
	[-84.1423, 9.9842]
];

/**
 * Resolves default map center and optional bounds from `siteSettings`.
 * Falls back safely to default coordinates if any value is missing or invalid.
 * @param {Record<string, any> | null | undefined} siteSettings
 * @returns {{
 *   center: { lat: number, lng: number },
 *   centerLngLat: [number, number],
 *   boundsEnabled: boolean,
 *   bounds: [[number, number], [number, number]] | null
 * }}
 */
export function resolveSiteMapConfig(siteSettings) {
	const s = siteSettings || {};
	const lat = Number(s.map_center_lat);
	const lng = Number(s.map_center_lng);
	const center =
		Number.isFinite(lat) &&
		Number.isFinite(lng) &&
		lat >= -90 &&
		lat <= 90 &&
		lng >= -180 &&
		lng <= 180
			? { lat, lng }
			: DEFAULT_MAP_CENTER;

	const boundsEnabled = s.map_bounds_enabled !== false;
	let bounds = null;
	if (boundsEnabled) {
		const swLat = Number(s.map_bounds_sw_lat);
		const swLng = Number(s.map_bounds_sw_lng);
		const neLat = Number(s.map_bounds_ne_lat);
		const neLng = Number(s.map_bounds_ne_lng);
		const validBounds =
			Number.isFinite(swLat) &&
			Number.isFinite(swLng) &&
			Number.isFinite(neLat) &&
			Number.isFinite(neLng) &&
			swLat >= -90 &&
			neLat <= 90 &&
			swLng >= -180 &&
			neLng <= 180 &&
			swLat < neLat &&
			swLng < neLng;
		bounds = validBounds
			? [
					[swLng, swLat],
					[neLng, neLat]
				]
			: DEFAULT_MAP_BOUNDS;
	}

	return {
		center,
		centerLngLat: [center.lng, center.lat],
		boundsEnabled,
		bounds
	};
}

const MIN_MERCATOR_LAT = -85;
const MAX_MERCATOR_LAT = 85;
const DEFAULT_BOUNDS_SPAN_LAT = DEFAULT_MAP_BOUNDS[1][1] - DEFAULT_MAP_BOUNDS[0][1];
const DEFAULT_BOUNDS_SPAN_LNG = DEFAULT_MAP_BOUNDS[1][0] - DEFAULT_MAP_BOUNDS[0][0];

export function roundCoord(value, precision = 5) {
	const num = Number(value);
	if (!Number.isFinite(num)) return value;
	const factor = 10 ** precision;
	return Math.round(num * factor) / factor;
}

function clampLat(lat) {
	return Math.min(MAX_MERCATOR_LAT, Math.max(MIN_MERCATOR_LAT, Number(lat)));
}

function clampLng(lng) {
	return Math.min(180, Math.max(-180, Number(lng)));
}

/**
 * Normalizes a center + bounds state object into valid finite bounds.
 */
export function normalizeBoundsBox(bounds) {
	const swLat = Number(bounds?.swLat);
	const swLng = Number(bounds?.swLng);
	const neLat = Number(bounds?.neLat);
	const neLng = Number(bounds?.neLng);
	if (
		Number.isFinite(swLat) &&
		Number.isFinite(swLng) &&
		Number.isFinite(neLat) &&
		Number.isFinite(neLng) &&
		swLat < neLat &&
		swLng < neLng
	) {
		return {
			swLat: roundCoord(clampLat(swLat)),
			swLng: roundCoord(clampLng(swLng)),
			neLat: roundCoord(clampLat(neLat)),
			neLng: roundCoord(clampLng(neLng))
		};
	}
	return {
		swLat: DEFAULT_MAP_BOUNDS[0][1],
		swLng: DEFAULT_MAP_BOUNDS[0][0],
		neLat: DEFAULT_MAP_BOUNDS[1][1],
		neLng: DEFAULT_MAP_BOUNDS[1][0]
	};
}

/**
 * Applies a corner or edge handle drag while keeping SW < NE.
 * @param {{ swLat: number, swLng: number, neLat: number, neLng: number }} bounds
 * @param {'nw'|'n'|'ne'|'e'|'se'|'s'|'sw'|'w'} handle
 * @param {{ lat: number, lng: number }} lngLat
 * @param {number} [minSpan=0.001]
 */
export function applyBoundsHandleDrag(bounds, handle, lngLat, minSpan = 0.001) {
	const current = normalizeBoundsBox(bounds);
	const lat = clampLat(lngLat?.lat ?? current.swLat);
	const lng = clampLng(lngLat?.lng ?? current.swLng);
	let { swLat, swLng, neLat, neLng } = current;

	if (handle.includes('w')) {
		swLng = Math.min(lng, neLng - minSpan);
	}
	if (handle.includes('e')) {
		neLng = Math.max(lng, swLng + minSpan);
	}
	if (handle.includes('s')) {
		swLat = Math.min(lat, neLat - minSpan);
	}
	if (handle.includes('n')) {
		neLat = Math.max(lat, swLat + minSpan);
	}

	return {
		swLat: roundCoord(clampLat(swLat)),
		swLng: roundCoord(clampLng(swLng)),
		neLat: roundCoord(clampLat(neLat)),
		neLng: roundCoord(clampLng(neLng))
	};
}

/**
 * Re-centers the current bounds box size around a center point.
 */
export function centerBoxAroundPoint(center, bounds) {
	const current = normalizeBoundsBox(bounds);
	const halfLat = Math.max(0.001, (current.neLat - current.swLat) / 2 || DEFAULT_BOUNDS_SPAN_LAT / 2);
	const halfLng = Math.max(0.001, (current.neLng - current.swLng) / 2 || DEFAULT_BOUNDS_SPAN_LNG / 2);
	const lat = clampLat(Number.isFinite(Number(center?.lat)) ? center.lat : DEFAULT_MAP_CENTER.lat);
	const lng = clampLng(Number.isFinite(Number(center?.lng)) ? center.lng : DEFAULT_MAP_CENTER.lng);

	const swLat = clampLat(lat - halfLat);
	const neLat = clampLat(lat + halfLat);
	const swLng = clampLng(lng - halfLng);
	const neLng = clampLng(lng + halfLng);

	return {
		swLat: roundCoord(Math.min(swLat, neLat - 0.001)),
		swLng: roundCoord(Math.min(swLng, neLng - 0.001)),
		neLat: roundCoord(Math.max(neLat, swLat + 0.001)),
		neLng: roundCoord(Math.max(neLng, swLng + 0.001))
	};
}

/**
 * Derives an inset center and bounds rectangle from the current map viewport.
 */
export function boundsFromViewport(viewportBounds, insetRatio = 0.16) {
	const swLat = clampLat(viewportBounds?.swLat ?? DEFAULT_MAP_BOUNDS[0][1]);
	const swLng = clampLng(viewportBounds?.swLng ?? DEFAULT_MAP_BOUNDS[0][0]);
	const neLat = clampLat(viewportBounds?.neLat ?? DEFAULT_MAP_BOUNDS[1][1]);
	const neLng = clampLng(viewportBounds?.neLng ?? DEFAULT_MAP_BOUNDS[1][0]);

	const spanLat = Math.max(0.002, neLat - swLat);
	const spanLng = Math.max(0.002, neLng - swLng);
	const center = {
		lat: roundCoord((swLat + neLat) / 2),
		lng: roundCoord((swLng + neLng) / 2)
	};

	const padLat = Math.max(0.0005, spanLat * insetRatio);
	const padLng = Math.max(0.0005, spanLng * insetRatio);

	return {
		center,
		bounds: {
			swLat: roundCoord(clampLat(Math.min(center.lat - 0.0005, swLat + padLat))),
			swLng: roundCoord(clampLng(Math.min(center.lng - 0.0005, swLng + padLng))),
			neLat: roundCoord(clampLat(Math.max(center.lat + 0.0005, neLat - padLat))),
			neLng: roundCoord(clampLng(Math.max(center.lng + 0.0005, neLng - padLng)))
		}
	};
}

/**
 * Returns true if point lies within (inclusive) the SW..NE bounds rectangle.
 */
export function isPointInBounds(point, bounds) {
	const lat = Number(point?.lat);
	const lng = Number(point?.lng);
	const swLat = Number(bounds?.swLat);
	const swLng = Number(bounds?.swLng);
	const neLat = Number(bounds?.neLat);
	const neLng = Number(bounds?.neLng);
	if (![lat, lng, swLat, swLng, neLat, neLng].every(Number.isFinite)) return false;
	return lat >= swLat && lat <= neLat && lng >= swLng && lng <= neLng;
}

/**
 * Returns the 8 corner and edge handle coordinates for a bounds rectangle.
 */
export function getBoundsHandlePositions(bounds) {
	const { swLat, swLng, neLat, neLng } = normalizeBoundsBox(bounds);
	const midLat = roundCoord((swLat + neLat) / 2);
	const midLng = roundCoord((swLng + neLng) / 2);
	return {
		nw: { lat: neLat, lng: swLng },
		n: { lat: neLat, lng: midLng },
		ne: { lat: neLat, lng: neLng },
		e: { lat: midLat, lng: neLng },
		se: { lat: swLat, lng: neLng },
		s: { lat: swLat, lng: midLng },
		sw: { lat: swLat, lng: swLng },
		w: { lat: midLat, lng: swLng }
	};
}

/**
 * Builds a GeoJSON FeatureCollection polygon for a SW..NE bounds rectangle.
 */
export function buildBoundsPolygonGeoJson(bounds) {
	const { swLat, swLng, neLat, neLng } = normalizeBoundsBox(bounds);
	return {
		type: 'FeatureCollection',
		features: [
			{
				type: 'Feature',
				properties: {},
				geometry: {
					type: 'Polygon',
					coordinates: [
						[
							[swLng, swLat],
							[neLng, swLat],
							[neLng, neLat],
							[swLng, neLat],
							[swLng, swLat]
						]
					]
				}
			}
		]
	};
}

/**
 * Formats approximate physical width × height of a bounds box in km or m.
 */
export function formatBoxDimensions(bounds) {
	const { swLat, swLng, neLat, neLng } = normalizeBoundsBox(bounds);
	const midLatRad = (((swLat + neLat) / 2) * Math.PI) / 180;
	const heightKm = Math.abs(neLat - swLat) * 111.32;
	const widthKm = Math.abs(neLng - swLng) * 111.32 * Math.max(0.05, Math.cos(midLatRad));
	const fmt = (km) => (km < 1 ? `${Math.round(km * 1000)} m` : `${km.toFixed(1)} km`);
	return `${fmt(widthKm)} × ${fmt(heightKm)}`;
}
