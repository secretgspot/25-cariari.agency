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
