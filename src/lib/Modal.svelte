<script>
	import Icon from '#lib/Icon.svelte';
	import { Button } from '#lib/buttons/index.js';

	/**
	 * Reusable accessible modal dialog with dark/gold agency styling,
	 * backdrop dismiss, Escape key handling, and Button audio/haptic feedback.
	 *
	 * @type {{
	 *   open?: boolean,
	 *   title: string,
	 *   titleId?: string,
	 *   danger?: boolean,
	 *   busy?: boolean,
	 *   onclose?: () => void,
	 *   children?: import('svelte').Snippet
	 * }}
	 */
	let {
		open = false,
		title,
		titleId = 'modal-title',
		danger = false,
		busy = false,
		onclose,
		children
	} = $props();

	function handleClose() {
		if (busy) return;
		onclose?.();
	}
</script>

{#if open}
	<div class="modal-backdrop" role="presentation" onclick={handleClose}>
		<div
			class="modal-card"
			class:danger-modal={danger}
			role="dialog"
			aria-modal="true"
			aria-labelledby={titleId}
			tabindex="-1"
			onkeydown={(e) => e.key === 'Escape' && handleClose()}
			onclick={(e) => e.stopPropagation()}
		>
			<div class="modal-header">
				<h2 id={titleId}>{title}</h2>
				<Button
					type="button"
					size="icon"
					sound_pattern="tick"
					buzz_pattern="tick"
					disabled={busy}
					aria-label="Close"
					onclick={handleClose}
				>
					{#snippet icon()}
						<Icon kind="cancel" size="16" />
					{/snippet}
				</Button>
			</div>

			{@render children?.()}
		</div>
	</div>
{/if}

<style>
	.modal-backdrop {
		position: fixed;
		inset: 0;
		background: rgba(0, 0, 0, 0.72);
		backdrop-filter: blur(4px);
		display: flex;
		align-items: center;
		justify-content: center;
		padding: var(--size-4);
		z-index: 60;
	}

	.modal-card {
		width: 100%;
		max-width: 480px;
		background: var(--surface-1);
		border: 1px solid var(--surface-3);
		border-radius: var(--radius-3);
		padding: var(--size-5);
		box-shadow: var(--shadow-5);
		display: flex;
		flex-direction: column;
		gap: var(--size-4);
	}

	.modal-card.danger-modal {
		border-color: rgba(239, 83, 80, 0.4);
	}

	.modal-header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--size-3);
	}

	.modal-header h2 {
		margin: 0;
		font-size: 1.25rem;
		color: var(--accent);
	}

	.danger-modal .modal-header h2 {
		color: #ef5350;
	}
</style>
