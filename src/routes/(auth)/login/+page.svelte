<script>
	import { enhance } from '$app/forms';
	import Notify from '#lib/Notify.svelte';
	import { goto, refreshAll } from '$app/navigation';
	import { navigating, page } from '$app/state';
	import Logo from '#lib/Logo.svelte';
	import { Button } from '#lib/buttons/index.js';
	import { isEmpty } from '#lib/utils/validators.js';
	import { playNotificationSound } from '#lib/utils/audio.js';
	import { vibrateNotification } from '#lib/utils/vibrate.js';
	import TokenVerification from '#lib/auth/TokenVerification.svelte';

	let { data } = $props();

	// State variables for the component
	let errorMessage = $state('');
	let successMessage = $state('');
	let isLoading = $state(false);
	let email = $state('');
	let currentView = $state('magic');

	/**
	 * Handles the verification of the login code via TokenVerification component.
	 */
	async function handleVerifyComplete(tokenValue) {
		errorMessage = '';
		successMessage = '';
		isLoading = true;

		// Call Supabase to verify the OTP
		const { data: verifyData, error: verifyOtpError } =
			await data.supabase.auth.verifyOtp({
				email,
				token: tokenValue,
				type: 'email',
			});

		if (verifyOtpError) {
			// If verification fails, trigger shake animation and show error
			playNotificationSound('fail');
			vibrateNotification('fail');
			errorMessage = verifyOtpError.message;
		} else {
			// If verification succeeds, show success message, invalidate all data, and redirect
			playNotificationSound('success');
			vibrateNotification('success');
			successMessage = 'Successfully verified! Redirecting...';
			currentView = 'verified';

			// Invalidate all server-side data to ensure session is refreshed
			await refreshAll();

			// Redirect to the intended page or default to root
			goto(data.redirectTo || '/');
		}

		// Reset loading state
		isLoading = false;
	}

	function handleVerifyError(message) {
		errorMessage = message;
	}
</script>

<svelte:head>
	<title>Sign-in {page.data.siteSettings?.site_name || 'Cariari Agency'}</title>
</svelte:head>

{#if !navigating.complete}
	<Logo type="regular" color="bw" fixed onclick={() => goto('/')} />
{/if}

<section class="login">
	{#if currentView === 'magic'}
		{#if data.allowPrivateAccess}
			<p>
				No password or personal identification is required to list your properties.<br />
				Signing in with an email allows you to edit properties you've listed.
			</p>
		{:else}
			<p>
				<strong>Agency Portal Sign-In</strong><br />
				Enter your authorized agent or administrator email to receive a one-time login code.
			</p>
		{/if}

		<form
			method="POST"
			action="?/requestCode"
			class="login-form"
			use:enhance={({ cancel }) => {
				errorMessage = '';
				successMessage = '';
				if (isEmpty(email)) {
					errorMessage = 'Email address cannot be empty.';
					cancel();
					return;
				}
				isLoading = true;
				return async ({ result }) => {
					isLoading = false;
					if (result.type === 'success') {
						currentView = 'verify';
						successMessage = result.data?.message || 'A login Token has been sent to your email!';
					} else if (result.type === 'failure') {
						errorMessage = result.data?.error || 'Unable to send login code.';
					} else {
						errorMessage = 'An unexpected error occurred. Please try again.';
					}
				};
			}}>
			<input
				type="email"
				name="email"
				bind:value={email}
				placeholder="Your email address"
				aria-label="Your email address"
				autocomplete="email"
				required />
			<Button
				type="submit"
				shadow
				size="block"
				loading={isLoading}
				disabled={isLoading}>
				Request login code
			</Button>
		</form>
	{/if}

	{#if currentView === 'verify'}
		<p>Please enter the 6-digit code you received by email.</p>

		<TokenVerification
			length={6}
			onComplete={handleVerifyComplete}
			onError={handleVerifyError}
			error={errorMessage}
			disabled={isLoading}
			autoFocus={true}
		/>

		{#if successMessage}
			<Notify type="success">{successMessage}</Notify>
		{/if}
		{#if errorMessage}
			<Notify type="danger">{errorMessage}</Notify>
		{/if}
	{/if}

	{#if successMessage && currentView !== 'verify'}
		<Notify type="success">{successMessage}</Notify>
	{/if}
	{#if errorMessage && currentView !== 'verify'}
		<Notify type="danger">{errorMessage}</Notify>
	{/if}
</section>

<style>
	section.login {
		display: flex;
		flex-direction: column;
		gap: var(--size-2);
		align-self: center;
		justify-self: center;
		justify-content: center;
		flex: 1;
		padding: var(--size-3);
		max-width: 39ch;
		/* Small tablets and larger mobile devices (481px - 768px) */
		@media (min-width: 481px) {
			max-width: 54ch;
		}
	}

	.login-form {
		display: flex;
		flex-direction: column;
		gap: var(--size-2);
		width: 100%;
	}
</style>
