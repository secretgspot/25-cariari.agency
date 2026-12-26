<script>
	import { enhance } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import { page } from '$app/state';
	import Nav from '#lib/Nav.svelte';
	import Icon from '#lib/Icon.svelte';
	import AdminBreadcrumb from '#lib/admin/AdminBreadcrumb.svelte';
	import { Button } from '#lib/buttons/index.js';
	import { addToast } from '#lib/toasts/index.js';

	/** @type {{ data: import('./$types').PageData }} */
	let { data } = $props();

	const siteName = $derived(page.data.siteSettings?.site_name || 'Cariari Agency');

	let formValues = $derived.by(() => {
		const reactive = $state({
			full_name: data.profile?.full_name || '',
			phone: data.profile?.phone || '',
			email: data.profile?.email || ''
		});
		return reactive;
	});

	let saving = $state(false);
	let pendingEmailHint = $derived(data.profile?.pending_email || '');

	const roleLabel = $derived(
		data.profile?.role === 'agent' ? 'Agency Realtor' : 'Private Account'
	);
</script>

<svelte:head>
	<title>Profile &amp; Contact | {siteName}</title>
</svelte:head>

<Nav fixed />

<main class="profile-page">
	<header class="page-header">
		<AdminBreadcrumb parentHref="/account" parentLabel="Account" current="Profile" />

		<div class="header-top">
			<div>
				<h1 class="gold-text">Profile &amp; Contact</h1>
				<p class="header-desc">
					Optional contact defaults. If provided, your name and phone automatically prefill when creating new listings.
				</p>
			</div>
			<span class={['role-pill', `role-${data.profile?.role || 'private'}`]}>{roleLabel}</span>
		</div>
	</header>

	{#if pendingEmailHint}
		<div class="pending-banner" role="status">
			<Icon kind="email" size="20" />
			<div>
				Email change pending confirmation: check <strong>{pendingEmailHint}</strong> to verify your new email address.
			</div>
		</div>
	{/if}

	<form
		method="POST"
		class="profile-card"
		use:enhance={() => {
			saving = true;
			return async ({ result }) => {
				saving = false;
				if (result.type === 'success') {
					if (result.data?.pendingEmail) {
						pendingEmailHint = result.data.pendingEmail;
					}
					addToast({
						message: result.data?.message || 'Profile updated.',
						type: 'success',
						timeout: 3500
					});
					await invalidateAll();
				} else if (result.type === 'failure') {
					addToast({
						message: result.data?.error || 'Could not update profile.',
						type: 'error',
						timeout: 4500
					});
				} else {
					addToast({
						message: 'An unexpected error occurred.',
						type: 'error',
						timeout: 4500
					});
				}
			};
		}}
	>
		<label class="field">
			<span>Full Name (Optional)</span>
			<input
				type="text"
				name="full_name"
				maxlength="120"
				placeholder="Jane Doe"
				bind:value={formValues.full_name}
			/>
		</label>

		<label class="field">
			<span>Phone / WhatsApp (Optional)</span>
			<input
				type="tel"
				name="phone"
				maxlength="50"
				placeholder="+506 8888-8888"
				bind:value={formValues.phone}
			/>
		</label>

		<label class="field">
			<span>Email Address *</span>
			<input
				type="email"
				name="email"
				required
				maxlength="254"
				bind:value={formValues.email}
			/>
			<small class="field-hint">
				Changing your email sends a verification link to the new address before switching.
			</small>
		</label>

		<footer class="card-footer">
			<Button type="submit" shadow loading={saving} disabled={saving}>
				{#snippet icon()}
					<Icon kind="save" size="20" />
				{/snippet}
				Save Profile
			</Button>
		</footer>
	</form>
</main>

<style>
	.profile-page {
		max-width: 720px;
		margin: 0 auto;
		padding: calc(var(--size-8) * 1.5) var(--size-4) var(--size-10);
		color: var(--text-1);
		display: flex;
		flex-direction: column;
		gap: var(--size-5);
		width: 100%;
		box-sizing: border-box;
	}

	.page-header {
		display: flex;
		flex-direction: column;
		gap: var(--size-2);
		border-bottom: 1px solid var(--surface-3);
		padding-bottom: var(--size-4);
	}

	.header-top {
		display: flex;
		flex-wrap: wrap;
		justify-content: space-between;
		align-items: flex-start;
		gap: var(--size-3);
	}

	h1 {
		font-size: clamp(1.55rem, 4vw, 2.2rem);
		font-weight: 700;
		margin: 0;
	}

	.header-desc {
		margin: var(--size-1) 0 0;
		color: var(--text-2);
		font-size: 0.94rem;
		line-height: 1.5;
	}

	.role-pill {
		padding: 5px 12px;
		border-radius: var(--radius-round);
		font-size: 0.75rem;
		font-weight: 700;
		text-transform: uppercase;
		letter-spacing: 0.05em;
		border: 1px solid var(--surface-3);
		background: var(--surface-2);
		color: var(--text-1);
		flex-shrink: 0;
	}

	.role-pill.role-agent {
		border-color: rgba(212, 175, 55, 0.5);
		background: rgba(212, 175, 55, 0.14);
		color: var(--accent);
	}

	.pending-banner {
		display: flex;
		align-items: flex-start;
		gap: var(--size-2);
		padding: var(--size-3) var(--size-4);
		border-radius: var(--radius-2);
		font-size: 0.9rem;
		line-height: 1.45;
		background: rgba(59, 130, 246, 0.14);
		border: 1px solid rgba(96, 165, 250, 0.4);
		color: #93c5fd;
	}

	.profile-card {
		background: var(--surface-2);
		border: 1px solid var(--surface-3);
		border-radius: var(--radius-3);
		padding: var(--size-5);
		display: flex;
		flex-direction: column;
		gap: var(--size-4);
	}

	.field {
		display: flex;
		flex-direction: column;
		gap: 6px;
	}

	.field span {
		font-size: 0.78rem;
		font-weight: 700;
		text-transform: uppercase;
		letter-spacing: 0.05em;
		color: var(--text-2);
	}

	.field input {
		width: 100%;
		padding: 10px 14px;
		border-radius: var(--radius-2);
		border: 1px solid var(--surface-3);
		background: var(--surface-1);
		color: var(--text-1);
		font-size: 0.95rem;
		box-sizing: border-box;
	}

	.field input:focus {
		outline: none;
		border-color: var(--accent);
	}

	.field-hint {
		color: var(--text-2);
		font-size: 0.78rem;
	}

	.card-footer {
		display: flex;
		justify-content: flex-end;
		padding-top: var(--size-3);
		border-top: 1px solid var(--surface-3);
	}
</style>
