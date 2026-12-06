<script>
	import Icon from '#lib/Icon.svelte';
	import { LinkButton } from '#lib/buttons/index.js';

	/** @type {{ current: string, parentHref?: string, parentLabel?: string }} */
	let { current, parentHref = '/admin', parentLabel = 'Admin Hub' } = $props();
</script>

<nav class="admin-breadcrumb" aria-label="Breadcrumb">
	<LinkButton
		href={parentHref}
		underline={false}
		sound_pattern="tick"
		buzz_pattern="tick"
		class="breadcrumb-link"
	>
		<Icon kind="icon_arrow_left" size="16" />
		<span>{parentLabel}</span>
	</LinkButton>
	<span class="breadcrumb-sep">/</span>
	<span class="breadcrumb-current">{current}</span>
</nav>

<style>
	.admin-breadcrumb {
		display: inline-flex;
		align-items: center;
		gap: var(--size-2);
		font-size: 0.9rem;
	}

	:global(.breadcrumb-link) {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		color: var(--text-2);
		text-decoration: none;
		font-weight: 600;
		transition: color var(--transition);
	}

	:global(.breadcrumb-link:hover) {
		color: var(--accent);
	}

	.breadcrumb-sep {
		color: var(--surface-4);
	}

	.breadcrumb-current {
		color: var(--text-1);
		font-weight: 600;
	}
</style>
