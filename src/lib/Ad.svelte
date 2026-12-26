<script>
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import { PUBLIC_AD_SERVER_URL } from '$app/env/public';
	import { normalizeHttpUrl } from '#lib/utils/validators.js';

	/**
	 * @typedef {Object} AdConfig
	 * @property {string} id - Unique ad identifier
	 * @property {string} file - Image filename
	 * @property {string} title - Ad title/alt text
	 * @property {string} href - Click destination URL
	 * @property {number} width - Ad width in pixels
	 * @property {number} height - Ad height in pixels
	 * @property {number} [weight] - Weight for random selection (higher = more likely)
	 * @property {boolean} [active] - Whether the ad is currently active
	 */

	const adsEnabled = $derived(page.data.siteSettings?.ads_enabled !== false);
	const adServerUrl = $derived(
		normalizeHttpUrl(page.data.siteSettings?.ad_server_url || PUBLIC_AD_SERVER_URL || '').replace(
			/\/$/,
			''
		)
	);

	/** @type {AdConfig | null} */
	let selectedAd = $state(null);
	let impressionLogged = $state(false);

	async function logImpression(ad) {
		if (impressionLogged || !ad.id || !adServerUrl) return;

		impressionLogged = true;

		try {
			const response = await fetch(`${adServerUrl}/ads/${encodeURIComponent(ad.id)}/impression`, {
				method: 'POST',
				headers: {
					'Content-Type': 'application/json'
				}
			});

			if (!response.ok) {
				console.error('Failed to log ad impression:', response.status, response.statusText);
			}
		} catch (error) {
			console.error('Error logging ad impression:', error);
		}
	}

	async function logClick(ad) {
		if (!ad.id || !adServerUrl) return;

		try {
			const response = await fetch(`${adServerUrl}/ads/${encodeURIComponent(ad.id)}/click`, {
				method: 'POST',
				headers: {
					'Content-Type': 'application/json'
				}
			});

			if (!response.ok) {
				console.error('Failed to log ad click:', response.status, response.statusText);
			}
		} catch (error) {
			console.error('Error logging ad click:', error);
		}
	}

	onMount(async () => {
		if (!adsEnabled || !adServerUrl) return;

		try {
			const response = await fetch(`${adServerUrl}/ad`);
			if (!response.ok) {
				if (response.status === 404) {
					selectedAd = null;
				} else {
					throw new Error(`HTTP ${response.status}`);
				}
			} else {
				selectedAd = await response.json();
			}
		} catch (error) {
			console.error('Error loading ad:', error);
			selectedAd = null;
		}
	});

	$effect(() => {
		if (adsEnabled && adServerUrl && selectedAd && !impressionLogged) {
			const timeoutId = setTimeout(() => logImpression(selectedAd), 1000);
			return () => clearTimeout(timeoutId);
		}
	});
</script>

{#if adsEnabled}
	{#if selectedAd}
		<a
			class="advertising"
			style="width:{selectedAd.width}px; height:{selectedAd.height}px; aspect-ratio:{selectedAd.width}/{selectedAd.height};"
			href={selectedAd.href}
			target="_blank"
			rel="noopener noreferrer"
			title={selectedAd.title}
			aria-label={selectedAd.title}
			onclick={() => logClick(selectedAd)}
		>
			<img
				src={selectedAd.file}
				alt={selectedAd.title}
				width={selectedAd.width}
				height={selectedAd.height}
				loading="lazy"
				decoding="async"
			/>
		</a>
	{:else}
		<div class="advertising-placeholder" aria-label="Advertisement placeholder">
			<small class="placeholder-text">
				Space for Ad<br />
				<span class="ad-text">AD</span>
			</small>
		</div>
	{/if}
{/if}

<style>
	.advertising {
		position: relative;
		display: block;
		line-height: 0;
		text-decoration: none;
		border-radius: var(--radius-2);
		background: var(--surface-1);
		color: var(--text-1);

		&:hover {
			filter: brightness(1.05);
		}

		&::after {
			content: 'ad';
			position: absolute;
			top: var(--size-1);
			right: var(--size-1);
			color: var(--text-1);
			line-height: 1;
			text-transform: uppercase;
			background: var(--surface-1);
			padding: calc(var(--size-1) / 2) calc(var(--size-1) / 2);
			border-radius: calc(var(--radius-2) / 2);
			pointer-events: none;
			font-size: xx-small;
		}

		img {
			width: 100%;
			height: 100%;
			object-fit: cover;
			border-radius: inherit;
		}
	}

	.advertising-placeholder {
		display: flex;
		justify-content: center;
		align-items: center;
		text-align: center;
		background: var(--surface-1);
		color: var(--text-1);
		border-radius: var(--radius-2);
		place-self: center;
		width: min-content;
		min-width: 320px;
		height: auto;
		min-height: 100px;
		aspect-ratio: 320/100;

		.placeholder-text {
			font-size: small;
			font-weight: 500;
			user-select: none;

			.ad-text {
				font-weight: 700;
				opacity: 0.7;
			}
		}
	}
</style>
