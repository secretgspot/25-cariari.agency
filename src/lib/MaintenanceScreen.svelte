<script>
	import Logo from '#lib/Logo.svelte';
	import Icon from '#lib/Icon.svelte';
	import { Button, LinkButton } from '#lib/buttons/index.js';

	/**
	 * @type {{
	 *   siteSettings?: Record<string, any>,
	 *   isLoggedIn?: boolean
	 * }}
	 */
	let { siteSettings = {}, isLoggedIn = false } = $props();

	const siteName = $derived(siteSettings?.site_name || 'Cariari Agency');
	const tagline = $derived(siteSettings?.site_tagline || 'Costa Rica Real Estate');
	const contactEmail = $derived(siteSettings?.contact_email || '');
	const contactPhone = $derived(siteSettings?.contact_phone || '');
	const officeAddress = $derived(siteSettings?.office_address || '');
</script>

<svelte:head>
	<title>Scheduled Maintenance | {siteName}</title>
	<meta name="robots" content="noindex, nofollow" />
</svelte:head>

<main class="maintenance-shell">
	<section class="maintenance-card" aria-labelledby="maintenance-title">
		<div class="brand-lockup">
			<Logo size={56} />
			<div>
				<div class="brand-name gold-text">{siteName}</div>
				{#if tagline}
					<div class="brand-tagline">{tagline}</div>
				{/if}
			</div>
		</div>

		<div class="status-badge">
			<Icon kind="warning" size="16" />
			<span>Scheduled Maintenance</span>
		</div>

		<h1 id="maintenance-title">We&rsquo;ll Be Right Back</h1>
		<p class="maintenance-desc">
			Public browsing is temporarily paused while we perform scheduled platform updates.
			Please check back shortly, or reach our team directly below.
		</p>

		{#if contactEmail || contactPhone || officeAddress}
			<div class="contact-strip">
				{#if contactPhone}
					<a href="tel:{contactPhone}" class="contact-item">
						<Icon kind="phone" size="16" />
						<span>{contactPhone}</span>
					</a>
				{/if}
				{#if contactEmail}
					<a href="mailto:{contactEmail}" class="contact-item">
						<Icon kind="email" size="16" />
						<span>{contactEmail}</span>
					</a>
				{/if}
				{#if officeAddress}
					<div class="contact-item">
						<Icon kind="icon_pin" size="16" />
						<span>{officeAddress}</span>
					</div>
				{/if}
			</div>
		{/if}

		<footer class="maintenance-footer">
			{#if isLoggedIn}
				<span class="account-note">Signed in with a non-administrator account.</span>
				<form action="/logout" method="POST">
					<Button type="submit" size="small">
						{#snippet icon()}
							<Icon kind="logout" size="16" />
						{/snippet}
						Sign Out
					</Button>
				</form>
			{:else}
				<LinkButton href="/login" underline={false} class="admin-login-link">
					<Icon kind="login" size="16" />
					<span>Administrator Sign In</span>
				</LinkButton>
			{/if}
		</footer>
	</section>
</main>

<style>
	.maintenance-shell {
		min-height: 100dvh;
		width: 100%;
		display: flex;
		align-items: center;
		justify-content: center;
		padding: var(--size-4);
		background: var(--surface-1);
		color: var(--text-1);
		box-sizing: border-box;
	}

	.maintenance-card {
		width: 100%;
		max-width: 560px;
		background: var(--surface-2);
		border: 1px solid var(--surface-3);
		border-radius: var(--radius-3);
		padding: clamp(1.5rem, 4vw, 2.75rem);
		box-shadow: var(--shadow-3);
		display: flex;
		flex-direction: column;
		align-items: center;
		text-align: center;
		gap: var(--size-4);
	}

	.brand-lockup {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: var(--size-2);
	}

	.brand-name {
		font-size: 1.35rem;
		font-weight: 700;
		letter-spacing: 0.03em;
	}

	.brand-tagline {
		font-size: 0.85rem;
		color: var(--text-2);
	}

	.gold-text {
		background-image: var(--gold-text);
		-webkit-background-clip: text;
		background-clip: text;
		-webkit-text-fill-color: transparent;
	}

	.status-badge {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		padding: 5px 14px;
		border-radius: var(--radius-round);
		background: rgba(245, 158, 11, 0.14);
		border: 1px solid rgba(251, 191, 36, 0.35);
		color: #fbbf24;
		font-size: 0.78rem;
		font-weight: 700;
		text-transform: uppercase;
		letter-spacing: 0.05em;
	}

	h1 {
		margin: 0;
		font-size: clamp(1.65rem, 4vw, 2.2rem);
		font-weight: 700;
		color: var(--text-1);
	}

	.maintenance-desc {
		margin: 0;
		color: var(--text-2);
		line-height: 1.6;
		font-size: 0.98rem;
		max-width: 440px;
	}

	.contact-strip {
		width: 100%;
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: var(--size-2);
		padding-top: var(--size-2);
	}

	.contact-item {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		padding: 7px 12px;
		border-radius: var(--radius-2);
		background: var(--surface-1);
		border: 1px solid var(--surface-3);
		color: var(--text-1);
		text-decoration: none;
		font-size: 0.85rem;
	}

	a.contact-item:hover {
		border-color: var(--accent);
		color: var(--accent);
	}

	.maintenance-footer {
		width: 100%;
		padding-top: var(--size-4);
		border-top: 1px solid var(--surface-3);
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: var(--size-2);
	}

	.account-note {
		font-size: 0.8rem;
		color: var(--text-2);
	}

	:global(.admin-login-link) {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		font-size: 0.85rem;
		font-weight: 600;
		color: var(--text-2);
		text-decoration: none;
		transition: color var(--transition);
	}

	:global(.admin-login-link:hover) {
		color: var(--accent);
	}
</style>
