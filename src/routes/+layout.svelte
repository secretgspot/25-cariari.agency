<script>
	import { navigating, page } from '$app/state';
	import { invalidate } from '$app/navigation';
	import { PUBLIC_GOOGLE_ANALYTICS_ID } from '$app/env/public';
	import { Toasts } from '#lib/toasts/index.js';
	import Splash from '#lib/Splash.svelte';
	import MaintenanceScreen from '#lib/MaintenanceScreen.svelte';
	import { normalizeHttpUrl } from '#lib/utils/validators.js';
	import 'open-props/style';

	let { children, data } = $props();

	const GA_TAG_PATTERN = /^(?:G|GT|AW|UA)-[A-Z0-9-]+$/i;

	const gaMeasurementId = $derived.by(() => {
		const raw = String(
			data.siteSettings?.google_analytics_id || PUBLIC_GOOGLE_ANALYTICS_ID || ''
		).trim();
		return GA_TAG_PATTERN.test(raw) ? raw : '';
	});

	const organizationJsonLd = $derived.by(() => {
		const s = data.siteSettings || {};
		const baseUrl =
			normalizeHttpUrl(s.site_url).replace(/\/$/, '') || page.url.origin;
		const sameAs = [
			normalizeHttpUrl(s.social_facebook),
			normalizeHttpUrl(s.social_instagram),
			normalizeHttpUrl(s.social_linkedin),
			normalizeHttpUrl(s.social_youtube)
		].filter(Boolean);

		const payload = {
			'@context': 'https://schema.org',
			'@type': 'RealEstateAgent',
			name: s.site_name || 'Cariari Agency',
			url: baseUrl,
			logo: `${baseUrl}/logo/logo_regular_gold.svg`
		};

		if (s.office_address) {
			payload.address = {
				'@type': 'PostalAddress',
				streetAddress: s.office_address
			};
		}

		if (s.contact_email || s.contact_phone) {
			payload.contactPoint = {
				'@type': 'ContactPoint',
				contactType: 'customer service',
				...(s.contact_email ? { email: s.contact_email } : {}),
				...(s.contact_phone ? { telephone: s.contact_phone } : {})
			};
		}

		if (sameAs.length > 0) {
			payload.sameAs = sameAs;
		}

		return JSON.stringify(payload).replace(/</g, '\\u003c');
	});

	// Set up auth state listener with proper cleanup
	$effect(() => {
		// Guard clause - exit early if supabase isn't available
		if (!data.supabase) return;

		const {
			data: { subscription },
		} = data.supabase.auth.onAuthStateChange((event) => {
			// Only invalidate on auth state changes that matter for the app
			if (event === 'SIGNED_IN' || event === 'SIGNED_OUT') {
				invalidate('supabase:auth');
			}
		});

		// Return cleanup function
		return () => {
			subscription?.unsubscribe();
		};
	});
</script>

<svelte:head>
	{@html `\x3Cscript type="application/ld+json">${organizationJsonLd}\x3C/script>`}
	{#if gaMeasurementId && !data.maintenanceBlocked}
		{@html `\x3Cscript async src="https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(gaMeasurementId)}">\x3C/script>\x3Cscript>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('config',${JSON.stringify(gaMeasurementId)});\x3C/script>`}
	{/if}
</svelte:head>

<Toasts />

{#if data.maintenanceBlocked}
	<MaintenanceScreen siteSettings={data.siteSettings} isLoggedIn={data.is_logged_in} />
{:else}
	{#if data.is_admin && data.maintenanceMode}
		<div class="maintenance-admin-pill" role="status">
			<span>Maintenance Mode ON (public paused)</span>
			<a href="/admin/settings">Settings</a>
		</div>
	{/if}
	{#if navigating.complete}
		<Splash />
	{/if}
	{@render children?.()}
{/if}

<style>
	.maintenance-admin-pill {
		position: fixed;
		bottom: 12px;
		left: 50%;
		transform: translateX(-50%);
		z-index: 45;
		display: inline-flex;
		align-items: center;
		gap: 10px;
		padding: 6px 14px;
		border-radius: 999px;
		background: rgba(245, 158, 11, 0.92);
		color: #111;
		font-size: 0.78rem;
		font-weight: 700;
		box-shadow: 0 6px 20px rgba(0, 0, 0, 0.35);
		white-space: nowrap;
	}

	.maintenance-admin-pill a {
		color: #111;
		text-decoration: underline;
	}
</style>
