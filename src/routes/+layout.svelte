<script>
	import { navigating } from '$app/state';
	import { afterNavigate, invalidate } from '$app/navigation';
	import { Toasts } from '#lib/toasts/index.js';
	import Splash from '#lib/Splash.svelte';
	import MaintenanceScreen from '#lib/MaintenanceScreen.svelte';
	import 'open-props/style';

	let { children, data } = $props();

	// console.log('🍖 page:', data);

	// Set up auth state listener with proper cleanup
	$effect(() => {
		// Guard clause - exit early if supabase isn't available
		if (!data.supabase) return;

		const {
			data: { subscription },
		} = data.supabase.auth.onAuthStateChange((event, session) => {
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
