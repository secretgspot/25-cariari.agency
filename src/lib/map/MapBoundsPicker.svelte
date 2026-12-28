<script>
	import { browser } from '$app/env';
	import { get } from 'svelte/store';
	import maplibregl from 'maplibre-gl';
	import 'maplibre-gl/dist/maplibre-gl.css';
	import Icon from '#lib/Icon.svelte';
	import { settings } from '#lib/settings/settings.js';
	import {
		DEFAULT_MAP_BOUNDS,
		DEFAULT_MAP_CENTER,
		applyBoundsHandleDrag,
		buildBoundsPolygonGeoJson,
		boundsFromViewport,
		centerBoxAroundPoint,
		formatBoxDimensions,
		getBoundsHandlePositions,
		isPointInBounds,
		normalizeBoundsBox,
		roundCoord
	} from '#lib/utils/mapUtils.js';

	let {
		centerLat = $bindable(DEFAULT_MAP_CENTER.lat),
		centerLng = $bindable(DEFAULT_MAP_CENTER.lng),
		boundsEnabled = true,
		swLat = $bindable(DEFAULT_MAP_BOUNDS[0][1]),
		swLng = $bindable(DEFAULT_MAP_BOUNDS[0][0]),
		neLat = $bindable(DEFAULT_MAP_BOUNDS[1][1]),
		neLng = $bindable(DEFAULT_MAP_BOUNDS[1][0])
	} = $props();

	const SOURCE_ID = 'admin-bounds-source';
	const FILL_LAYER_ID = 'admin-bounds-fill';
	const LINE_LAYER_ID = 'admin-bounds-outline';
	const LIGHT_STYLE = 'https://tiles.openfreemap.org/styles/positron';
	const DARK_STYLE = 'https://tiles.openfreemap.org/styles/dark';

	const HANDLE_CONFIG = [
		{ key: 'nw', label: 'Northwest corner', kind: 'corner', cursor: 'nwse-resize' },
		{ key: 'n', label: 'North edge', kind: 'edge', cursor: 'ns-resize' },
		{ key: 'ne', label: 'Northeast corner', kind: 'corner', cursor: 'nesw-resize' },
		{ key: 'e', label: 'East edge', kind: 'edge', cursor: 'ew-resize' },
		{ key: 'se', label: 'Southeast corner', kind: 'corner', cursor: 'nwse-resize' },
		{ key: 's', label: 'South edge', kind: 'edge', cursor: 'ns-resize' },
		{ key: 'sw', label: 'Southwest corner', kind: 'corner', cursor: 'nesw-resize' },
		{ key: 'w', label: 'West edge', kind: 'edge', cursor: 'ew-resize' }
	];

	let mapLayer = $state('street');
	let styleReady = $state(false);

	// Imperative MapLibre objects kept non-reactive so updates don't re-trigger $effect loops
	let mapInstance = null;
	let centerMarker = null;
	let handleMarkers = {};
	let activeHandle = null;
	let isDraggingCenter = false;

	let normalizedCenter = $derived.by(() => {
		const lat = Number(centerLat);
		const lng = Number(centerLng);
		return {
			lat: Number.isFinite(lat) ? roundCoord(lat) : DEFAULT_MAP_CENTER.lat,
			lng: Number.isFinite(lng) ? roundCoord(lng) : DEFAULT_MAP_CENTER.lng
		};
	});

	let normalizedBox = $derived(
		normalizeBoundsBox({ swLat, swLng, neLat, neLng })
	);

	let boxDimensions = $derived(formatBoxDimensions(normalizedBox));
	let centerInsideBounds = $derived(isPointInBounds(normalizedCenter, normalizedBox));

	function buildSatelliteStyle() {
		return {
			version: 8,
			sources: {
				'esri-satellite': {
					type: 'raster',
					tiles: [
						'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'
					],
					tileSize: 256,
					attribution:
						'© Esri, i-cubed, USDA, USGS, AEX, GeoEye, Getmapping, Aerogrid, IGN, IGP, UPR-EGP, and the GIS User Community'
				}
			},
			layers: [{ id: 'esri-satellite-layer', type: 'raster', source: 'esri-satellite' }]
		};
	}

	function resolveThemeMode() {
		if (!browser) return 'dark';
		const theme = get(settings)?.theme ?? 'System';
		if (theme === 'Dark') return 'dark';
		if (theme === 'Light') return 'light';
		return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
	}

	function resolveStyle(layer = mapLayer) {
		if (layer === 'satellite') return buildSatelliteStyle();
		return resolveThemeMode() === 'dark' ? DARK_STYLE : LIGHT_STYLE;
	}

	function handleStyleImageMissing({ id }) {
		if (!mapInstance || id !== 'wood-pattern' || mapInstance.hasImage(id)) return;
		const size = 8;
		const data = new Uint8Array(size * size * 4);
		for (let y = 0; y < size; y += 1) {
			for (let x = 0; x < size; x += 1) {
				const index = (y * size + x) * 4;
				const grain = (x + y) % 4 === 0;
				data[index] = grain ? 58 : 38;
				data[index + 1] = grain ? 58 : 38;
				data[index + 2] = grain ? 58 : 38;
				data[index + 3] = 160;
			}
		}
		mapInstance.addImage(id, { width: size, height: size, data });
	}

	function ensureBoundsLayers() {
		if (!mapInstance) return;
		const data = buildBoundsPolygonGeoJson(normalizedBox);

		if (!mapInstance.getSource(SOURCE_ID)) {
			mapInstance.addSource(SOURCE_ID, { type: 'geojson', data });
		}
		if (!mapInstance.getLayer(FILL_LAYER_ID)) {
			mapInstance.addLayer({
				id: FILL_LAYER_ID,
				type: 'fill',
				source: SOURCE_ID,
				paint: {
					'fill-color': '#d4af37',
					'fill-opacity': boundsEnabled ? 0.16 : 0.05
				}
			});
		}
		if (!mapInstance.getLayer(LINE_LAYER_ID)) {
			mapInstance.addLayer({
				id: LINE_LAYER_ID,
				type: 'line',
				source: SOURCE_ID,
				paint: {
					'line-color': boundsEnabled ? '#d4af37' : '#94a3b8',
					'line-width': boundsEnabled ? 2.5 : 1.75
				}
			});
		}
	}

	function syncMapVisuals(box = normalizedBox, center = normalizedCenter) {
		if (!mapInstance) return;

		if (styleReady) {
			ensureBoundsLayers();
			const src = mapInstance.getSource(SOURCE_ID);
			if (src) {
				src.setData(buildBoundsPolygonGeoJson(box));
			}
			if (mapInstance.getLayer(FILL_LAYER_ID)) {
				mapInstance.setPaintProperty(FILL_LAYER_ID, 'fill-opacity', boundsEnabled ? 0.16 : 0.05);
			}
			if (mapInstance.getLayer(LINE_LAYER_ID)) {
				mapInstance.setPaintProperty(
					LINE_LAYER_ID,
					'line-color',
					boundsEnabled ? '#d4af37' : '#94a3b8'
				);
				mapInstance.setPaintProperty(
					LINE_LAYER_ID,
					'line-dasharray',
					boundsEnabled ? null : [3, 3]
				);
			}
		}

		if (centerMarker && !isDraggingCenter) {
			const cur = centerMarker.getLngLat();
			if (Math.abs(cur.lng - center.lng) > 1e-6 || Math.abs(cur.lat - center.lat) > 1e-6) {
				centerMarker.setLngLat([center.lng, center.lat]);
			}
		}

		const handleCoords = getBoundsHandlePositions(box);
		for (const { key } of HANDLE_CONFIG) {
			const marker = handleMarkers[key];
			if (!marker) continue;
			const el = marker.getElement();
			el.classList.toggle('is-muted', !boundsEnabled);

			if (activeHandle === key) continue;
			const target = handleCoords[key];
			const cur = marker.getLngLat();
			if (Math.abs(cur.lng - target.lng) > 1e-6 || Math.abs(cur.lat - target.lat) > 1e-6) {
				marker.setLngLat([target.lng, target.lat]);
			}
		}
	}

	function applyBoxValues(nextBox) {
		swLat = nextBox.swLat;
		swLng = nextBox.swLng;
		neLat = nextBox.neLat;
		neLng = nextBox.neLng;
	}

	function applyCenterValues(nextCenter) {
		centerLat = roundCoord(nextCenter.lat);
		centerLng = roundCoord(nextCenter.lng);
	}

	function createCenterMarkerElement() {
		const wrapper = document.createElement('div');
		wrapper.className = 'bounds-center-marker';
		wrapper.title = 'Default map center (drag to move)';
		wrapper.innerHTML = `
			<span class="bounds-center-pin"></span>
			<span class="bounds-center-badge">CENTER</span>
		`;
		return wrapper;
	}

	function createHandleElement(cfg) {
		const hit = document.createElement('div');
		hit.className = `bounds-handle-hit bounds-handle-${cfg.kind}`;
		hit.style.cursor = cfg.cursor;
		hit.title = `Drag ${cfg.label} to resize bounds`;

		const knob = document.createElement('span');
		knob.className = 'bounds-handle-knob';
		hit.appendChild(knob);
		return hit;
	}

	function fitMapToBox(animate = true) {
		if (!mapInstance) return;
		const { swLat: sLat, swLng: sLng, neLat: nLat, neLng: nLng } = normalizedBox;
		const fitSwLng = Math.min(sLng, normalizedCenter.lng);
		const fitSwLat = Math.min(sLat, normalizedCenter.lat);
		const fitNeLng = Math.max(nLng, normalizedCenter.lng);
		const fitNeLat = Math.max(nLat, normalizedCenter.lat);

		mapInstance.fitBounds(
			[
				[fitSwLng, fitSwLat],
				[fitNeLng, fitNeLat]
			],
			{ padding: 56, maxZoom: 16, duration: animate ? 450 : 0 }
		);
	}

	function handleSnapToView() {
		if (!mapInstance) return;
		const viewBounds = mapInstance.getBounds();
		const sw = viewBounds.getSouthWest();
		const ne = viewBounds.getNorthEast();
		const snapped = boundsFromViewport({
			swLat: sw.lat,
			swLng: sw.lng,
			neLat: ne.lat,
			neLng: ne.lng
		});
		applyCenterValues(snapped.center);
		applyBoxValues(snapped.bounds);
		syncMapVisuals(snapped.bounds, snapped.center);
	}

	function handleCenterBoxOnPin() {
		const nextBox = centerBoxAroundPoint(normalizedCenter, normalizedBox);
		applyBoxValues(nextBox);
		syncMapVisuals(nextBox, normalizedCenter);
	}

	function handleMovePinInsideBox() {
		const mid = {
			lat: roundCoord((normalizedBox.swLat + normalizedBox.neLat) / 2),
			lng: roundCoord((normalizedBox.swLng + normalizedBox.neLng) / 2)
		};
		applyCenterValues(mid);
		syncMapVisuals(normalizedBox, mid);
	}

	function handleToggleLayer() {
		if (!mapInstance) return;
		mapLayer = mapLayer === 'street' ? 'satellite' : 'street';
		styleReady = false;
		mapInstance.setStyle(resolveStyle(mapLayer));
	}

	function attachMap(node) {
		if (!browser || !node) return;

		const initialBox = normalizeBoundsBox({ swLat, swLng, neLat, neLng });
		const initialCenter = normalizedCenter;

		mapInstance = new maplibregl.Map({
			container: node,
			style: resolveStyle(mapLayer),
			center: [initialCenter.lng, initialCenter.lat],
			bounds: [
				[initialBox.swLng, initialBox.swLat],
				[initialBox.neLng, initialBox.neLat]
			],
			fitBoundsOptions: { padding: 56, maxZoom: 16 },
			minZoom: 1,
			maxZoom: 19,
			attributionControl: false,
			dragRotate: false,
			touchPitch: false,
			renderWorldCopies: false
		});

		mapInstance.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');
		mapInstance.on('styleimagemissing', handleStyleImageMissing);

		mapInstance.on('style.load', () => {
			styleReady = true;
			syncMapVisuals();
			mapInstance?.resize();
		});

		mapInstance.on('click', (event) => {
			const target = event.originalEvent?.target;
			if (target?.closest?.('.bounds-handle-hit, .bounds-center-marker, .maplibregl-ctrl')) {
				return;
			}
			if (event.lngLat) {
				applyCenterValues({ lat: event.lngLat.lat, lng: event.lngLat.lng });
			}
		});

		centerMarker = new maplibregl.Marker({
			element: createCenterMarkerElement(),
			anchor: 'bottom',
			draggable: true
		})
			.setLngLat([initialCenter.lng, initialCenter.lat])
			.addTo(mapInstance);

		centerMarker.on('dragstart', () => {
			isDraggingCenter = true;
		});
		centerMarker.on('drag', () => {
			const lngLat = centerMarker?.getLngLat();
			if (!lngLat) return;
			const nextCenter = { lat: roundCoord(lngLat.lat), lng: roundCoord(lngLat.lng) };
			applyCenterValues(nextCenter);
		});
		centerMarker.on('dragend', () => {
			const lngLat = centerMarker?.getLngLat();
			isDraggingCenter = false;
			if (lngLat) {
				const nextCenter = { lat: roundCoord(lngLat.lat), lng: roundCoord(lngLat.lng) };
				applyCenterValues(nextCenter);
				syncMapVisuals(normalizedBox, nextCenter);
			}
		});

		const initialHandles = getBoundsHandlePositions(initialBox);
		const createdHandles = {};
		for (const cfg of HANDLE_CONFIG) {
			const pos = initialHandles[cfg.key];
			const marker = new maplibregl.Marker({
				element: createHandleElement(cfg),
				anchor: 'center',
				draggable: true
			})
				.setLngLat([pos.lng, pos.lat])
				.addTo(mapInstance);

			marker.on('dragstart', () => {
				activeHandle = cfg.key;
			});
			marker.on('drag', () => {
				const lngLat = marker.getLngLat();
				const nextBox = applyBoundsHandleDrag(
					{ swLat, swLng, neLat, neLng },
					cfg.key,
					{ lat: lngLat.lat, lng: lngLat.lng }
				);
				applyBoxValues(nextBox);
				syncMapVisuals(nextBox, normalizedCenter);
			});
			marker.on('dragend', () => {
				const lngLat = marker.getLngLat();
				const nextBox = applyBoundsHandleDrag(
					{ swLat, swLng, neLat, neLng },
					cfg.key,
					{ lat: lngLat.lat, lng: lngLat.lng }
				);
				activeHandle = null;
				applyBoxValues(nextBox);
				syncMapVisuals(nextBox, normalizedCenter);
			});

			createdHandles[cfg.key] = marker;
		}
		handleMarkers = createdHandles;

		let resizeObserver;
		if (window.ResizeObserver) {
			resizeObserver = new ResizeObserver(() => mapInstance?.resize());
			resizeObserver.observe(node);
		}

		return () => {
			resizeObserver?.disconnect();
			centerMarker?.remove();
			centerMarker = null;
			for (const marker of Object.values(handleMarkers)) {
				marker.remove();
			}
			handleMarkers = {};
			mapInstance?.remove();
			mapInstance = null;
			styleReady = false;
		};
	}

	$effect(() => {
		// Track reactive bounds, center, enabled flag, and style readiness to sync the overlay
		const box = normalizedBox;
		const center = normalizedCenter;
		const ready = styleReady;
		const locked = boundsEnabled;
		if (ready && typeof locked === 'boolean') {
			syncMapVisuals(box, center);
		}
	});
</script>

<div class="bounds-picker">
	<div class="picker-toolbar">
		<p class="picker-instructions">
			Click the map or drag the <strong>CENTER</strong> pin to set the starting point. Drag any corner or side handle to resize the boundary area.
		</p>

		<div class="toolbar-actions">
			<button
				type="button"
				class="tool-btn"
				onclick={handleSnapToView}
				title="Set Center and Bounds to match the area currently visible on this map"
			>
				<Icon kind="target" size="15" />
				<span>Use Current View</span>
			</button>

			<button
				type="button"
				class="tool-btn"
				onclick={handleCenterBoxOnPin}
				title="Re-center the boundary rectangle symmetrically around the Center pin"
			>
				<Icon kind="icon_pin" size="15" />
				<span>Center Box on Pin</span>
			</button>

			<button
				type="button"
				class="tool-btn"
				onclick={() => fitMapToBox(true)}
				title="Zoom map to fit the saved Center and Boundary box"
			>
				<Icon kind="view" size="15" />
				<span>Fit to Box</span>
			</button>

			<button
				type="button"
				class="tool-btn"
				class:is-active={mapLayer === 'satellite'}
				onclick={handleToggleLayer}
				title="Switch between Street Map and Satellite Imagery"
			>
				<Icon kind="layers" size="15" />
				<span>{mapLayer === 'satellite' ? 'Streets' : 'Satellite'}</span>
			</button>
		</div>
	</div>

	<div class="map-frame">
		<div class="map-canvas" {@attach attachMap}></div>
		<span class="bounds-status-badge" class:is-locked={boundsEnabled}>
			{boundsEnabled ? 'Area Lock Active' : 'Lock OFF (Preview Only)'}
		</span>
	</div>

	<div class="picker-summary">
		<span class="summary-chip">
			<strong>Center:</strong> {normalizedCenter.lat.toFixed(5)}, {normalizedCenter.lng.toFixed(5)}
		</span>
		<span class="summary-chip">
			<strong>Box Size:</strong> ~{boxDimensions}
		</span>
	</div>

	{#if boundsEnabled && !centerInsideBounds}
		<div class="center-warning" role="status">
			<span>
				The Center pin is outside your boundary box, so visitors will start clamped to the box edge.
			</span>
			<div class="warning-actions">
				<button type="button" class="tool-btn tool-btn-warn" onclick={handleMovePinInsideBox}>
					Move Pin Inside Box
				</button>
				<button type="button" class="tool-btn tool-btn-warn" onclick={handleCenterBoxOnPin}>
					Center Box on Pin
				</button>
			</div>
		</div>
	{/if}
</div>

<style>
	@import './maplibre-gl.css';

	.bounds-picker {
		display: flex;
		flex-direction: column;
		gap: var(--size-3);
	}

	.picker-toolbar {
		display: flex;
		flex-direction: column;
		gap: var(--size-2);
	}

	.picker-instructions {
		margin: 0;
		font-size: 0.85rem;
		color: var(--text-2);
		line-height: 1.45;

		strong {
			color: var(--accent);
			font-weight: 700;
		}
	}

	.toolbar-actions {
		display: flex;
		flex-wrap: wrap;
		gap: var(--size-2);
	}

	.tool-btn {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		padding: 6px 11px;
		border-radius: var(--radius-2);
		border: 1px solid var(--surface-3);
		background: var(--surface-2);
		color: var(--text-1);
		font-size: 0.8rem;
		font-weight: 600;
		cursor: pointer;
		transition: all var(--transition);

		&:hover {
			border-color: var(--accent);
			color: var(--accent);
		}

		&.is-active {
			border-color: var(--accent);
			background: rgba(212, 175, 55, 0.14);
			color: var(--accent);
		}
	}

	.tool-btn-warn {
		border-color: rgba(245, 158, 11, 0.45);
		background: rgba(245, 158, 11, 0.12);
		color: var(--text-1);

		&:hover {
			border-color: #f59e0b;
			color: #f59e0b;
		}
	}

	.map-frame {
		position: relative;
		border-radius: var(--radius-2);
		overflow: hidden;
		border: 1px solid var(--surface-3);
		background: var(--surface-2);
	}

	.map-canvas {
		width: 100%;
		height: clamp(300px, 46vh, 440px);
		min-height: 280px;
	}

	.bounds-status-badge {
		position: absolute;
		top: 10px;
		left: 10px;
		z-index: 2;
		pointer-events: none;
		padding: 4px 10px;
		border-radius: 9999px;
		font-size: 0.72rem;
		font-weight: 700;
		letter-spacing: 0.04em;
		text-transform: uppercase;
		background: rgba(15, 23, 42, 0.82);
		color: #cbd5e1;
		border: 1px solid rgba(148, 163, 184, 0.4);
		backdrop-filter: blur(4px);

		&.is-locked {
			color: #f5c542;
			border-color: rgba(212, 175, 55, 0.55);
		}
	}

	.picker-summary {
		display: flex;
		flex-wrap: wrap;
		gap: var(--size-2);
	}

	.summary-chip {
		font-size: 0.8rem;
		color: var(--text-2);
		background: var(--surface-2);
		border: 1px solid var(--surface-3);
		border-radius: var(--radius-2);
		padding: 4px 10px;
		font-variant-numeric: tabular-nums;

		strong {
			color: var(--text-1);
			margin-right: 4px;
		}
	}

	.center-warning {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--size-2);
		padding: var(--size-2) var(--size-3);
		border-radius: var(--radius-2);
		background: rgba(245, 158, 11, 0.12);
		border: 1px solid rgba(245, 158, 11, 0.4);
		font-size: 0.82rem;
		color: var(--text-1);
	}

	.warning-actions {
		display: flex;
		flex-wrap: wrap;
		gap: var(--size-2);
	}

	/* MapLibre Marker Styles */
	:global(.bounds-center-marker) {
		position: relative;
		width: 25px;
		height: 41px;
		cursor: grab;
		user-select: none;
		z-index: 4;
	}

	:global(.bounds-center-marker:active) {
		cursor: grabbing;
	}

	:global(.bounds-center-pin) {
		display: block;
		width: 25px;
		height: 41px;
		background: url('/map/marker-icon.svg') center / contain no-repeat;
		filter: drop-shadow(0 2px 4px rgba(0, 0, 0, 0.45));
	}

	:global(.bounds-center-badge) {
		position: absolute;
		top: calc(100% + 2px);
		left: 50%;
		transform: translateX(-50%);
		white-space: nowrap;
		font-size: 9px;
		font-weight: 800;
		letter-spacing: 0.06em;
		padding: 1px 5px;
		border-radius: 9999px;
		background: rgba(15, 23, 42, 0.9);
		color: #f5c542;
		border: 1px solid #d4af37;
		line-height: 1.3;
	}

	:global(.bounds-handle-hit) {
		width: 28px;
		height: 28px;
		display: flex;
		align-items: center;
		justify-content: center;
		touch-action: none;
		z-index: 5;
	}

	:global(.bounds-handle-knob) {
		width: 13px;
		height: 13px;
		border-radius: 3px;
		background: #f5c542;
		border: 2px solid #0f172a;
		box-shadow: 0 1px 4px rgba(0, 0, 0, 0.55);
		transition: transform 0.12s ease, opacity 0.12s ease;
	}

	:global(.bounds-handle-edge .bounds-handle-knob) {
		width: 10px;
		height: 10px;
		border-radius: 9999px;
		background: #ffffff;
		border: 2px solid #d4af37;
	}

	:global(.bounds-handle-hit:hover .bounds-handle-knob) {
		transform: scale(1.25);
	}

	:global(.bounds-handle-hit.is-muted .bounds-handle-knob) {
		opacity: 0.55;
		background: #cbd5e1;
		border-color: #334155;
	}
</style>
