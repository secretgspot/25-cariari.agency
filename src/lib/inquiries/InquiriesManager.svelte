<script>
	import { enhance } from '$app/forms';
	import { goto, invalidateAll } from '$app/navigation';
	import { page } from '$app/state';
	import Nav from '#lib/Nav.svelte';
	import Icon from '#lib/Icon.svelte';
	import AdminBreadcrumb from '#lib/admin/AdminBreadcrumb.svelte';
	import Modal from '#lib/Modal.svelte';
	import { Button, LinkButton } from '#lib/buttons/index.js';
	import { addToast } from '#lib/toasts/index.js';
	import { tapFeedback } from '#lib/utils/feedback.js';
	import { formatCurrency } from '#lib/utils/formatters.js';
	import {
		STATUS_META,
		VALID_INQUIRY_STATUSES,
		filterAndSortInquiries,
		groupInquiriesByProperty
	} from '#lib/inquiries/inquiryUtils.js';

	/**
	 * @type {{
	 *   data: {
	 *     inquiries: Array<Record<string, any>>,
	 *     counts: { all: number, new: number, contacted: number, closed: number },
	 *     propertyOptions: Array<Record<string, any>>,
	 *     ownerOptions: Array<Record<string, any>>,
	 *     role: string,
	 *     is_admin: boolean,
	 *     is_agent: boolean,
	 *     initialFilters: {
	 *       status: string,
	 *       propertyId: string,
	 *       ownerId: string,
	 *       days: string,
	 *       sort: string,
	 *       group: string,
	 *       query: string
	 *     }
	 *   },
	 *   mode?: 'admin' | 'workspace'
	 * }}
	 */
	let { data, mode = 'admin' } = $props();

	const siteName = $derived(page.data.siteSettings?.site_name || 'Cariari Agency');

	// Writable $derived stays synchronized with server data & URL drill-downs without $effect
	let statusFilter = $derived(data.initialFilters?.status || 'all');
	let propertyFilter = $derived(data.initialFilters?.propertyId || 'all');
	let ownerFilter = $derived(data.initialFilters?.ownerId || 'all');
	let daysFilter = $derived(data.initialFilters?.days || 'all');
	let sortBy = $derived(data.initialFilters?.sort || 'newest');
	let viewMode = $derived(data.initialFilters?.group === 'property' ? 'property' : 'list');
	let searchQuery = $derived(data.initialFilters?.query || '');

	let visibleLimit = $state(25);
	let busyInquiryId = $state(null);
	let deletingInquiry = $state(null);
	let deleteBusy = $state(false);
	let expandedMessages = $state({});

	const filteredInquiries = $derived.by(() =>
		filterAndSortInquiries(data.inquiries || [], {
			status: statusFilter,
			propertyId: propertyFilter,
			ownerId: data.is_admin ? ownerFilter : 'all',
			days: daysFilter,
			query: searchQuery,
			sort: sortBy
		})
	);

	const visibleInquiries = $derived(filteredInquiries.slice(0, visibleLimit));
	const remainingCount = $derived(Math.max(0, filteredInquiries.length - visibleInquiries.length));

	const groupedInquiries = $derived.by(() =>
		viewMode === 'property' ? groupInquiriesByProperty(visibleInquiries) : []
	);

	const activePropertyOption = $derived(
		propertyFilter !== 'all'
			? (data.propertyOptions || []).find((p) => p.id === propertyFilter) || null
			: null
	);

	const hasActiveFilters = $derived(
		statusFilter !== 'all' ||
			propertyFilter !== 'all' ||
			(data.is_admin && ownerFilter !== 'all') ||
			daysFilter !== 'all' ||
			searchQuery.trim() !== '' ||
			sortBy !== 'newest' ||
			viewMode !== 'list'
	);

	function syncUrlParams(updates) {
		if (typeof window === 'undefined') return;
		const url = new URL(window.location.href);
		for (const [key, val] of Object.entries(updates)) {
			if (key === 'property') {
				url.searchParams.delete('property');
				if (!val || val === 'all') {
					url.searchParams.delete('mls');
				} else {
					const matchedProp = (data.propertyOptions || []).find((p) => p.id === val);
					url.searchParams.set('mls', matchedProp?.msl || String(val));
				}
				continue;
			}
			if (
				!val ||
				val === 'all' ||
				(key === 'sort' && val === 'newest') ||
				(key === 'group' && val === 'list')
			) {
				url.searchParams.delete(key);
			} else {
				url.searchParams.set(key, String(val));
			}
		}
		goto(url, {
			state: page.state,
			shallow: true,
			replace: true,
			keepFocus: true,
			noScroll: true
		});
	}

	function setStatusFilter(next) {
		statusFilter = next;
		visibleLimit = 25;
		syncUrlParams({ status: next });
	}

	function setPropertyFilter(next) {
		propertyFilter = next;
		visibleLimit = 25;
		syncUrlParams({ property: next });
	}

	function setOwnerFilter(next) {
		ownerFilter = next;
		visibleLimit = 25;
		syncUrlParams({ owner: next });
	}

	function setDaysFilter(next) {
		daysFilter = next;
		visibleLimit = 25;
		syncUrlParams({ days: next });
	}

	function setSortBy(next) {
		sortBy = next;
		syncUrlParams({ sort: next });
	}

	function setViewMode(next) {
		viewMode = next;
		syncUrlParams({ group: next });
	}

	function handleSearchInput(e) {
		searchQuery = e.currentTarget.value;
		visibleLimit = 25;
		syncUrlParams({ q: searchQuery.trim() });
	}

	function resetAllFilters() {
		statusFilter = 'all';
		propertyFilter = 'all';
		ownerFilter = 'all';
		daysFilter = 'all';
		sortBy = 'newest';
		viewMode = 'list';
		searchQuery = '';
		visibleLimit = 25;
		syncUrlParams({
			status: null,
			property: null,
			owner: null,
			days: null,
			sort: null,
			group: null,
			q: null
		});
	}

	function toggleMessageExpand(id) {
		expandedMessages = {
			...expandedMessages,
			[id]: !expandedMessages[id]
		};
	}

	function formatDateTime(iso) {
		if (!iso) return 'Unknown date';
		return new Date(iso).toLocaleString('en-US', {
			year: 'numeric',
			month: 'short',
			day: 'numeric',
			hour: 'numeric',
			minute: '2-digit'
		});
	}

	function formatRelativeAge(iso) {
		if (!iso) return '';
		const diffMs = Date.now() - new Date(iso).getTime();
		if (!Number.isFinite(diffMs) || diffMs < 0) return 'Just now';
		const mins = Math.floor(diffMs / 60000);
		if (mins < 60) return mins <= 1 ? 'Just now' : `${mins}m ago`;
		const hours = Math.floor(mins / 60);
		if (hours < 24) return `${hours}h ago`;
		const days = Math.floor(hours / 24);
		if (days < 30) return `${days}d ago`;
		const months = Math.floor(days / 30);
		return `${months}mo ago`;
	}

	function handleStatusEnhance(inquiryId) {
		return () => {
			busyInquiryId = inquiryId;
			return async ({ result }) => {
				busyInquiryId = null;
				if (result.type === 'success') {
					addToast({
						message: result.data?.message || 'Inquiry status updated.',
						type: 'success',
						timeout: 2600
					});
					await invalidateAll();
				} else if (result.type === 'failure') {
					addToast({
						message: result.data?.error || 'Could not update inquiry status.',
						type: 'error',
						timeout: 4500
					});
				} else {
					addToast({
						message: 'Unexpected error updating inquiry.',
						type: 'error',
						timeout: 4500
					});
				}
			};
		};
	}

	function handleDeleteEnhance() {
		return () => {
			deleteBusy = true;
			return async ({ result }) => {
				deleteBusy = false;
				if (result.type === 'success') {
					deletingInquiry = null;
					addToast({
						message: result.data?.message || 'Inquiry deleted.',
						type: 'success',
						timeout: 3000
					});
					await invalidateAll();
				} else if (result.type === 'failure') {
					addToast({
						message: result.data?.error || 'Failed to delete inquiry.',
						type: 'error',
						timeout: 4500
					});
				} else {
					addToast({
						message: 'Unexpected error deleting inquiry.',
						type: 'error',
						timeout: 4500
					});
				}
			};
		};
	}
</script>

<svelte:head>
	<title>
		{activePropertyOption
			? `Inquiries for ${activePropertyOption.msl}`
			: mode === 'admin'
				? 'Inquiries & Leads'
				: 'My Inquiries & Leads'} | {siteName}
	</title>
</svelte:head>

<Nav fixed />

<main class="inquiries-page">
	<header class="page-header">
		{#if mode === 'admin'}
			<AdminBreadcrumb current={activePropertyOption ? `Inquiries · ${activePropertyOption.msl}` : 'Inquiries & Leads'} />
		{:else}
			<AdminBreadcrumb
				current={activePropertyOption ? `Inquiries · ${activePropertyOption.msl}` : 'Inquiries & Leads'}
				parentHref={data.is_admin ? '/admin' : '/account'}
				parentLabel={data.is_admin ? 'Admin Hub' : 'Account'}
			/>
		{/if}

		<div class="header-main">
			<div>
				<h1 class="gold-text">
					{#if activePropertyOption}
						Inquiries for {activePropertyOption.msl}
					{:else}
						{mode === 'admin' ? 'Inquiries & Lead Pipeline' : 'My Listing Inquiries'}
					{/if}
				</h1>
				<p class="header-desc">
					{#if activePropertyOption}
						Showing leads for <strong>{activePropertyOption.msl}</strong> ({activePropertyOption.address}).
						<button
							type="button"
							class="inline-reset-link"
							use:tapFeedback={{ sound: 'tick', buzz: 'tick' }}
							onclick={() => setPropertyFilter('all')}
						>
							View all listings
						</button>
					{:else if data.is_admin && mode === 'admin'}
						Review, filter, and triage buyer and renter leads across every listing.
					{:else if data.is_admin}
						Viewing all agency leads. Use filters below to focus by agent, listing, or status.
					{:else}
						Review and respond to buyer and renter leads submitted on your own listings.
					{/if}
				</p>
			</div>

			{#if data.is_admin}
				<div class="header-actions">
					<LinkButton href="/admin/stats" underline={false} class="stats-drill-link">
						<Icon kind="receipt" size="16" />
						<span>Market Stats</span>
					</LinkButton>
				</div>
			{/if}
		</div>
	</header>

	<!-- Pipeline Status Tabs -->
	<section class="pipeline-strip" aria-label="Filter leads by status">
		<button
			type="button"
			class={['pipeline-tab', { active: statusFilter === 'all' }]}
			use:tapFeedback={{ sound: 'tick', buzz: 'tick' }}
			onclick={() => setStatusFilter('all')}
		>
			<span class="tab-label">All Leads</span>
			<span class="tab-count">{data.counts.all}</span>
		</button>
		<button
			type="button"
			class={['pipeline-tab', 'tab-new', { active: statusFilter === 'new' }]}
			use:tapFeedback={{ sound: 'tick', buzz: 'tick' }}
			onclick={() => setStatusFilter('new')}
		>
			<span class="tab-label">New</span>
			<span class="tab-count">{data.counts.new}</span>
		</button>
		<button
			type="button"
			class={['pipeline-tab', 'tab-contacted', { active: statusFilter === 'contacted' }]}
			use:tapFeedback={{ sound: 'tick', buzz: 'tick' }}
			onclick={() => setStatusFilter('contacted')}
		>
			<span class="tab-label">In Progress</span>
			<span class="tab-count">{data.counts.contacted}</span>
		</button>
		<button
			type="button"
			class={['pipeline-tab', 'tab-closed', { active: statusFilter === 'closed' }]}
			use:tapFeedback={{ sound: 'tick', buzz: 'tick' }}
			onclick={() => setStatusFilter('closed')}
		>
			<span class="tab-label">Closed</span>
			<span class="tab-count">{data.counts.closed}</span>
		</button>
	</section>

	<!-- Search, Filter, Sort & Organize Bar -->
	<section class="controls-card" aria-label="Search, filter, and organize inquiries">
		<div class="controls-grid">
			<label class="control-field search-field">
				<span class="control-label">Search</span>
				<input
					type="search"
					placeholder="Name, email, phone, MLS, or message..."
					value={searchQuery}
					oninput={handleSearchInput}
				/>
			</label>

			<label class="control-field">
				<span class="control-label">Listing</span>
				<select
					value={propertyFilter}
					onchange={(e) => setPropertyFilter(e.currentTarget.value)}
				>
					<option value="all">All Listings ({data.propertyOptions.length})</option>
					{#each data.propertyOptions as propOpt (propOpt.id)}
						<option value={propOpt.id}>
							{propOpt.msl} · {propOpt.address} ({propOpt.inquiryCount})
						</option>
					{/each}
				</select>
			</label>

			{#if data.is_admin && data.ownerOptions.length > 0}
				<label class="control-field">
					<span class="control-label">Listing Owner</span>
					<select
						value={ownerFilter}
						onchange={(e) => setOwnerFilter(e.currentTarget.value)}
					>
						<option value="all">All Owners ({data.ownerOptions.length})</option>
						{#each data.ownerOptions as ownerOpt (ownerOpt.id)}
							<option value={ownerOpt.id}>
								{ownerOpt.label} ({ownerOpt.inquiryCount})
							</option>
						{/each}
					</select>
				</label>
			{/if}

			<label class="control-field">
				<span class="control-label">Timeframe</span>
				<select value={daysFilter} onchange={(e) => setDaysFilter(e.currentTarget.value)}>
					<option value="all">All Time</option>
					<option value="7">Last 7 Days</option>
					<option value="30">Last 30 Days</option>
					<option value="90">Last 90 Days</option>
				</select>
			</label>

			<label class="control-field">
				<span class="control-label">Sort By</span>
				<select value={sortBy} onchange={(e) => setSortBy(e.currentTarget.value)}>
					<option value="newest">Newest First</option>
					<option value="oldest">Oldest First</option>
					<option value="status">Status Priority</option>
					<option value="msl">Property MLS</option>
				</select>
			</label>

			<div class="control-field view-toggle-field">
				<span class="control-label">Organize</span>
				<div class="view-toggle" role="group" aria-label="View layout">
					<button
						type="button"
						class={['view-btn', { active: viewMode === 'list' }]}
						use:tapFeedback={{ sound: 'tick', buzz: 'tick' }}
						onclick={() => setViewMode('list')}
					>
						Inbox
					</button>
					<button
						type="button"
						class={['view-btn', { active: viewMode === 'property' }]}
						use:tapFeedback={{ sound: 'tick', buzz: 'tick' }}
						onclick={() => setViewMode('property')}
					>
						By Listing
					</button>
				</div>
			</div>
		</div>

		<div class="controls-footer">
			<div class="results-summary">
				<span>
					Showing <strong>{visibleInquiries.length}</strong> of
					<strong>{filteredInquiries.length}</strong>
					{filteredInquiries.length === 1 ? 'inquiry' : 'inquiries'}
				</span>
				{#if activePropertyOption}
					<button
						type="button"
						class="active-chip"
						use:tapFeedback={{ sound: 'tick', buzz: 'tick' }}
						onclick={() => setPropertyFilter('all')}
						title="Clear listing filter"
					>
						<span>Listing: {activePropertyOption.msl}</span>
						<Icon kind="cancel" size="12" />
					</button>
				{/if}
			</div>

			{#if hasActiveFilters}
				<Button type="button" size="small" onclick={resetAllFilters}>
					{#snippet icon()}
						<Icon kind="cancel" size="14" />
					{/snippet}
					Reset Filters
				</Button>
			{/if}
		</div>
	</section>

	<!-- Lead Card Snippet -->
	{#snippet inquiryCard(inq, showPropertyLink)}
		{@const isLongMessage = (inq.message || '').length > 240}
		{@const isExpanded = Boolean(expandedMessages[inq.id])}
		{@const isBusy = busyInquiryId === inq.id}
		<article class={['lead-card', `status-${inq.status}`]}>
			<div class="lead-card-top">
				<div class="lead-identity">
					<div class="lead-title-row">
						<span class="status-pill pill-{inq.status}">
							{STATUS_META[inq.status].badgeText}
						</span>
						<h3 class="lead-name">{inq.name}</h3>
					</div>
					<div class="lead-time" title={formatDateTime(inq.created_at)}>
						{formatRelativeAge(inq.created_at)} &bull; {formatDateTime(inq.created_at)}
					</div>
				</div>

				{#if showPropertyLink}
					<a
						href="/{inq.property_id}"
						class="listing-chip"
						title="Open listing {inq.property.msl}"
					>
						{#if inq.property.photo}
							<img
								src={inq.property.photo}
								alt={inq.property.msl}
								class="listing-thumb"
								loading="lazy"
							/>
						{:else}
							<span class="listing-thumb-fallback">
								<Icon kind="home" size="18" />
							</span>
						{/if}
						<span class="listing-chip-info">
							<strong class="listing-msl">{inq.property.msl}</strong>
							<span class="listing-addr">{inq.property.address}</span>
						</span>
					</a>
				{/if}
			</div>

			<div class="lead-contact-bar">
				<a href="mailto:{inq.email}" class="contact-pill">
					<Icon kind="email" size="15" />
					<span>{inq.email}</span>
				</a>
				<a href="tel:{inq.phone}" class="contact-pill">
					<Icon kind="phone" size="15" />
					<span>{inq.phone}</span>
				</a>
				{#if data.is_admin && (inq.property.ownerName || inq.property.ownerEmail)}
					<span class="owner-pill" title="Assigned property owner">
						Owner: {inq.property.ownerName || inq.property.ownerEmail}
					</span>
				{/if}
			</div>

			{#if inq.message}
				<div class="lead-message-box">
					<p class={['lead-message', { clamped: isLongMessage && !isExpanded }]}>
						{inq.message}
					</p>
					{#if isLongMessage}
						<button
							type="button"
							class="expand-msg-btn"
							use:tapFeedback={{ sound: 'tick', buzz: 'tick' }}
							onclick={() => toggleMessageExpand(inq.id)}
						>
							{isExpanded ? 'Show less' : 'Read full message'}
						</button>
					{/if}
				</div>
			{:else}
				<p class="lead-message-empty">No message provided by the lead.</p>
			{/if}

			<div class="lead-actions">
				<div class="status-switcher" role="group" aria-label="Update lead status">
					{#each VALID_INQUIRY_STATUSES as st (st)}
						<form method="POST" action="?/updateStatus" use:enhance={handleStatusEnhance(inq.id)}>
							<input type="hidden" name="id" value={inq.id} />
							<input type="hidden" name="status" value={st} />
							<button
								type="submit"
								disabled={isBusy || inq.status === st}
								class={['status-step-btn', `step-${st}`, { current: inq.status === st }]}
								use:tapFeedback={{ sound: 'tick', buzz: 'tick' }}
							>
								{STATUS_META[st].label}
							</button>
						</form>
					{/each}
				</div>

				<div class="utility-actions">
					<Button
						type="button"
						size="small"
						class="red"
						disabled={isBusy}
						onclick={() => (deletingInquiry = inq)}
					>
						{#snippet icon()}
							<Icon kind="delete" size="15" />
						{/snippet}
						Delete
					</Button>
				</div>
			</div>
		</article>
	{/snippet}

	<!-- Main Inquiry Results -->
	{#if filteredInquiries.length === 0}
		<section class="empty-card">
			<Icon kind="email" size="36" />
			<h2>No Inquiries Found</h2>
			<p>
				{#if data.counts.all === 0}
					{data.is_admin
						? 'No buyer or renter inquiries have been received yet.'
						: 'No inquiries have been submitted on your listings yet.'}
				{:else}
					No leads match the current search or filter settings.
				{/if}
			</p>
			{#if hasActiveFilters}
				<Button type="button" size="small" shadow onclick={resetAllFilters}>
					Reset Filters
				</Button>
			{/if}
		</section>
	{:else if viewMode === 'property'}
		<section class="grouped-list" aria-label="Inquiries grouped by listing">
			{#each groupedInquiries as group (group.propertyId)}
				<div class="property-group-card">
					<header class="group-header">
						<div class="group-title-wrap">
							{#if group.property.photo}
								<img
									src={group.property.photo}
									alt={group.property.msl}
									class="group-thumb"
									loading="lazy"
								/>
							{:else}
								<span class="group-thumb-fallback">
									<Icon kind="home" size="22" />
								</span>
							{/if}
							<div>
								<div class="group-msl-row">
									<a href="/{group.propertyId}" class="group-msl gold-text">
										{group.property.msl}
									</a>
									{#if group.property.price}
										<span class="group-price">{formatCurrency(group.property.price)}</span>
									{/if}
									{#if group.property.rent}
										<span class="group-rent">{formatCurrency(group.property.rent)}/mo</span>
									{/if}
								</div>
								<div class="group-addr">{group.property.address}</div>
							</div>
						</div>

						<div class="group-badges">
							<span class="group-total">{group.counts.all} total</span>
							{#if group.counts.new > 0}
								<span class="status-pill pill-new">{group.counts.new} New</span>
							{/if}
							{#if group.counts.contacted > 0}
								<span class="status-pill pill-contacted">
									{group.counts.contacted} In Progress
								</span>
							{/if}
							{#if group.counts.closed > 0}
								<span class="status-pill pill-closed">{group.counts.closed} Closed</span>
							{/if}
						</div>
					</header>

					<div class="group-leads">
						{#each group.inquiries as inq (inq.id)}
							{@render inquiryCard(inq, false)}
						{/each}
					</div>
				</div>
			{/each}
		</section>
	{:else}
		<section class="leads-list" aria-label="Inquiries list">
			{#each visibleInquiries as inq (inq.id)}
				{@render inquiryCard(inq, true)}
			{/each}
		</section>
	{/if}

	{#if remainingCount > 0}
		<div class="load-more-wrap">
			<Button
				type="button"
				size="small"
				shadow
				onclick={() => (visibleLimit += 25)}
			>
				Show More ({remainingCount} remaining)
			</Button>
		</div>
	{/if}
</main>

<!-- DELETE CONFIRMATION MODAL -->
<Modal
	open={Boolean(deletingInquiry)}
	title="Delete Inquiry"
	titleId="delete-inquiry-title"
	busy={deleteBusy}
	maxWidth="440px"
	onclose={() => (deletingInquiry = null)}
>
	{#if deletingInquiry}
		<form method="POST" action="?/delete" class="modal-form" use:enhance={handleDeleteEnhance()}>
			<input type="hidden" name="id" value={deletingInquiry.id} />

			<p class="delete-warning">
				Remove inquiry from <strong>{deletingInquiry.name}</strong> ({deletingInquiry.email})
				for listing <strong>{deletingInquiry.property.msl}</strong>?
			</p>
			<p class="delete-sub">
				This permanently deletes the lead record from the database.
			</p>

			<div class="modal-footer">
				<Button
					type="button"
					size="small"
					disabled={deleteBusy}
					onclick={() => (deletingInquiry = null)}
				>
					{#snippet icon()}
						<Icon kind="cancel" size="16" />
					{/snippet}
					Cancel
				</Button>
				<Button
					type="submit"
					size="small"
					shadow
					class="red"
					loading={deleteBusy}
					disabled={deleteBusy}
				>
					{#snippet icon()}
						<Icon kind="delete" size="16" />
					{/snippet}
					Delete Inquiry
				</Button>
			</div>
		</form>
	{/if}
</Modal>

<style>
	.inquiries-page {
		max-width: 1180px;
		margin: 0 auto;
		padding: calc(var(--size-8) * 1.5) var(--size-4) var(--size-10);
		color: var(--text-1);
		display: flex;
		flex-direction: column;
		gap: var(--size-5);
		width: 100%;
		box-sizing: border-box;
		min-width: 0;
	}

	.page-header {
		display: flex;
		flex-direction: column;
		gap: var(--size-2);
		border-bottom: 1px solid var(--surface-3);
		padding-bottom: var(--size-4);
	}

	.header-main {
		display: flex;
		flex-wrap: wrap;
		justify-content: space-between;
		align-items: flex-end;
		gap: var(--size-4);
	}

	h1 {
		font-size: clamp(1.65rem, 4vw, 2.35rem);
		font-weight: 700;
		margin: 0;
	}

	.header-desc {
		color: var(--text-2);
		font-size: 0.95rem;
		margin: var(--size-1) 0 0;
	}

	.inline-reset-link {
		margin-left: 8px;
		padding: 0;
		border: none;
		background: transparent;
		color: var(--accent);
		font-size: inherit;
		font-weight: 600;
		text-decoration: underline;
		cursor: pointer;
	}

	:global(.stats-drill-link) {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		padding: 8px 14px;
		border-radius: var(--radius-2);
		border: 1px solid var(--surface-3);
		background: var(--surface-2);
		color: var(--text-1);
		text-decoration: none;
		font-size: 0.85rem;
		font-weight: 600;
		transition:
			border-color var(--transition),
			color var(--transition);
	}

	:global(.stats-drill-link:hover) {
		border-color: var(--accent);
		color: var(--accent);
	}

	/* Pipeline Status Tabs */
	.pipeline-strip {
		display: flex;
		flex-wrap: wrap;
		gap: var(--size-2);
	}

	.pipeline-tab {
		display: inline-flex;
		align-items: center;
		gap: var(--size-2);
		padding: 9px 15px;
		border-radius: var(--radius-round);
		border: 1px solid var(--surface-3);
		background: var(--surface-2);
		color: var(--text-2);
		font-size: 0.85rem;
		font-weight: 600;
		cursor: pointer;
		transition:
			background var(--transition),
			border-color var(--transition),
			color var(--transition);
	}

	.pipeline-tab:hover {
		border-color: var(--accent);
		color: var(--text-1);
	}

	.pipeline-tab.active {
		background: rgba(212, 175, 55, 0.16);
		border-color: var(--accent);
		color: var(--accent);
	}

	.pipeline-tab.tab-new.active {
		background: rgba(59, 130, 246, 0.18);
		border-color: rgba(96, 165, 250, 0.6);
		color: #60a5fa;
	}

	.pipeline-tab.tab-contacted.active {
		background: rgba(245, 158, 11, 0.18);
		border-color: rgba(251, 191, 36, 0.6);
		color: #fbbf24;
	}

	.pipeline-tab.tab-closed.active {
		background: rgba(34, 197, 94, 0.18);
		border-color: rgba(74, 222, 128, 0.6);
		color: #4ade80;
	}

	.tab-count {
		padding: 2px 8px;
		border-radius: var(--radius-round);
		background: var(--surface-1);
		font-size: 0.75rem;
		font-weight: 700;
	}

	/* Filter, Sort & Organize Bar */
	.controls-card {
		background: var(--surface-2);
		border: 1px solid var(--surface-3);
		border-radius: var(--radius-3);
		padding: var(--size-4);
		display: flex;
		flex-direction: column;
		gap: var(--size-3);
	}

	.controls-grid {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(170px, 1fr));
		gap: var(--size-3);
		align-items: end;
	}

	.search-field {
		grid-column: span 2;
	}

	@media (max-width: 640px) {
		.search-field {
			grid-column: span 1;
		}
	}

	.control-field {
		display: flex;
		flex-direction: column;
		gap: 6px;
		min-width: 0;
	}

	.control-label {
		font-size: 0.72rem;
		font-weight: 700;
		text-transform: uppercase;
		letter-spacing: 0.05em;
		color: var(--text-2);
	}

	.control-field input,
	.control-field select {
		width: 100%;
		padding: 9px 12px;
		border-radius: var(--radius-2);
		border: 1px solid var(--surface-3);
		background: var(--surface-1);
		color: var(--text-1);
		font-size: 0.88rem;
		box-sizing: border-box;
	}

	.control-field input:focus,
	.control-field select:focus {
		outline: none;
		border-color: var(--accent);
	}

	.view-toggle {
		display: grid;
		grid-template-columns: 1fr 1fr;
		background: var(--surface-1);
		border: 1px solid var(--surface-3);
		border-radius: var(--radius-2);
		padding: 2px;
		gap: 2px;
	}

	.view-btn {
		border: none;
		background: transparent;
		color: var(--text-2);
		padding: 7px 10px;
		border-radius: calc(var(--radius-2) - 2px);
		font-size: 0.82rem;
		font-weight: 600;
		cursor: pointer;
		transition:
			background var(--transition),
			color var(--transition);
	}

	.view-btn.active {
		background: rgba(212, 175, 55, 0.2);
		color: var(--accent);
	}

	.controls-footer {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--size-2);
		padding-top: var(--size-2);
		border-top: 1px solid var(--surface-3);
	}

	.results-summary {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--size-2);
		font-size: 0.85rem;
		color: var(--text-2);
	}

	.active-chip {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		padding: 4px 10px;
		border-radius: var(--radius-round);
		border: 1px solid rgba(212, 175, 55, 0.45);
		background: rgba(212, 175, 55, 0.14);
		color: var(--accent);
		font-size: 0.78rem;
		font-weight: 600;
		cursor: pointer;
	}

	/* Leads List & Grouped View */
	.leads-list,
	.grouped-list {
		display: flex;
		flex-direction: column;
		gap: var(--size-4);
	}

	.property-group-card {
		background: var(--surface-2);
		border: 1px solid var(--surface-3);
		border-radius: var(--radius-3);
		padding: var(--size-4);
		display: flex;
		flex-direction: column;
		gap: var(--size-3);
	}

	.group-header {
		display: flex;
		flex-wrap: wrap;
		justify-content: space-between;
		align-items: center;
		gap: var(--size-3);
		padding-bottom: var(--size-3);
		border-bottom: 1px solid var(--surface-3);
	}

	.group-title-wrap {
		display: flex;
		align-items: center;
		gap: var(--size-3);
		min-width: 0;
	}

	.group-thumb,
	.group-thumb-fallback {
		width: 56px;
		height: 44px;
		border-radius: var(--radius-2);
		object-fit: cover;
		flex-shrink: 0;
		border: 1px solid var(--surface-3);
	}

	.group-thumb-fallback {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		background: var(--surface-1);
		color: var(--text-2);
	}

	.group-msl-row {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: var(--size-2);
	}

	.group-msl {
		font-size: 1.05rem;
		font-weight: 700;
		text-decoration: none;
	}

	.group-msl:hover {
		text-decoration: underline;
	}

	.group-price {
		font-weight: 600;
		font-size: 0.9rem;
	}

	.group-rent {
		color: var(--text-2);
		font-size: 0.85rem;
	}

	.group-addr {
		font-size: 0.82rem;
		color: var(--text-2);
	}

	.group-badges {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 6px;
	}

	.group-total {
		font-size: 0.78rem;
		color: var(--text-2);
		font-weight: 600;
		margin-right: 4px;
	}

	.group-leads {
		display: flex;
		flex-direction: column;
		gap: var(--size-3);
	}

	/* Individual Lead Card */
	.lead-card {
		background: var(--surface-2);
		border: 1px solid var(--surface-3);
		border-left: 3px solid var(--surface-4);
		border-radius: var(--radius-3);
		padding: var(--size-4);
		display: flex;
		flex-direction: column;
		gap: var(--size-3);
	}

	.property-group-card .lead-card {
		background: var(--surface-1);
	}

	.lead-card.status-new {
		border-left-color: #60a5fa;
	}

	.lead-card.status-contacted {
		border-left-color: #fbbf24;
	}

	.lead-card.status-closed {
		border-left-color: #4ade80;
	}

	.lead-card-top {
		display: flex;
		flex-wrap: wrap;
		justify-content: space-between;
		align-items: flex-start;
		gap: var(--size-3);
	}

	.lead-identity {
		display: flex;
		flex-direction: column;
		gap: 4px;
		min-width: 0;
	}

	.lead-title-row {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--size-2);
	}

	.lead-name {
		margin: 0;
		font-size: 1.1rem;
		font-weight: 700;
		word-break: break-word;
	}

	.lead-time {
		font-size: 0.8rem;
		color: var(--text-2);
	}

	.status-pill {
		font-size: 0.72rem;
		font-weight: 700;
		text-transform: uppercase;
		letter-spacing: 0.04em;
		padding: 3px 9px;
		border-radius: var(--radius-round);
		border: 1px solid transparent;
	}

	.pill-new {
		background: rgba(59, 130, 246, 0.16);
		color: #60a5fa;
		border-color: rgba(59, 130, 246, 0.35);
	}

	.pill-contacted {
		background: rgba(245, 158, 11, 0.16);
		color: #fbbf24;
		border-color: rgba(245, 158, 11, 0.35);
	}

	.pill-closed {
		background: rgba(34, 197, 94, 0.16);
		color: #4ade80;
		border-color: rgba(34, 197, 94, 0.35);
	}

	.listing-chip {
		display: inline-flex;
		align-items: center;
		gap: 10px;
		padding: 6px 10px;
		border-radius: var(--radius-2);
		border: 1px solid var(--surface-3);
		background: var(--surface-1);
		color: var(--text-1);
		text-decoration: none;
		max-width: 100%;
		transition: border-color var(--transition);
	}

	.listing-chip:hover {
		border-color: var(--accent);
	}

	.listing-thumb,
	.listing-thumb-fallback {
		width: 40px;
		height: 32px;
		border-radius: 4px;
		object-fit: cover;
		flex-shrink: 0;
	}

	.listing-thumb-fallback {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		background: var(--surface-2);
		color: var(--text-2);
	}

	.listing-chip-info {
		display: flex;
		flex-direction: column;
		min-width: 0;
	}

	.listing-msl {
		font-size: 0.85rem;
		color: var(--accent);
	}

	.listing-addr {
		font-size: 0.75rem;
		color: var(--text-2);
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
		max-width: 210px;
	}

	.lead-contact-bar {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--size-2);
	}

	.contact-pill,
	.owner-pill {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		padding: 5px 10px;
		border-radius: var(--radius-2);
		background: var(--surface-1);
		border: 1px solid var(--surface-3);
		font-size: 0.83rem;
		color: var(--text-1);
		text-decoration: none;
		word-break: break-all;
	}

	.property-group-card .contact-pill,
	.property-group-card .owner-pill {
		background: var(--surface-2);
	}

	.contact-pill:hover {
		border-color: var(--accent);
		color: var(--accent);
	}

	.owner-pill {
		color: var(--text-2);
		font-size: 0.78rem;
	}

	.lead-message-box {
		background: var(--surface-1);
		border: 1px solid var(--surface-3);
		border-radius: var(--radius-2);
		padding: var(--size-3);
	}

	.property-group-card .lead-message-box {
		background: var(--surface-2);
	}

	.lead-message {
		margin: 0;
		font-size: 0.92rem;
		line-height: 1.55;
		white-space: pre-wrap;
		word-break: break-word;
	}

	.lead-message.clamped {
		display: -webkit-box;
		-webkit-line-clamp: 3;
		line-clamp: 3;
		-webkit-box-orient: vertical;
		overflow: hidden;
	}

	.expand-msg-btn {
		margin-top: 6px;
		padding: 0;
		border: none;
		background: transparent;
		color: var(--accent);
		font-size: 0.8rem;
		font-weight: 600;
		cursor: pointer;
	}

	.lead-message-empty {
		margin: 0;
		font-size: 0.84rem;
		font-style: italic;
		color: var(--text-2);
	}

	.lead-actions {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--size-3);
		padding-top: var(--size-2);
		border-top: 1px solid var(--surface-3);
	}

	.status-switcher {
		display: flex;
		flex-wrap: wrap;
		gap: 6px;
	}

	.status-step-btn {
		padding: 6px 12px;
		border-radius: var(--radius-2);
		border: 1px solid var(--surface-3);
		background: var(--surface-1);
		color: var(--text-2);
		font-size: 0.8rem;
		font-weight: 600;
		cursor: pointer;
		transition:
			border-color var(--transition),
			color var(--transition),
			background var(--transition);
	}

	.status-step-btn:hover:not(:disabled) {
		border-color: var(--accent);
		color: var(--text-1);
	}

	.status-step-btn.step-new.current {
		background: rgba(59, 130, 246, 0.2);
		border-color: rgba(96, 165, 250, 0.7);
		color: #60a5fa;
	}

	.status-step-btn.step-contacted.current {
		background: rgba(245, 158, 11, 0.2);
		border-color: rgba(251, 191, 36, 0.7);
		color: #fbbf24;
	}

	.status-step-btn.step-closed.current {
		background: rgba(34, 197, 94, 0.2);
		border-color: rgba(74, 222, 128, 0.7);
		color: #4ade80;
	}

	.status-step-btn:disabled {
		cursor: default;
		opacity: 0.85;
	}

	.empty-card {
		background: var(--surface-2);
		border: 1px solid var(--surface-3);
		border-radius: var(--radius-3);
		padding: var(--size-8) var(--size-4);
		text-align: center;
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: var(--size-2);
		color: var(--text-2);
	}

	.empty-card h2 {
		margin: var(--size-1) 0 0;
		color: var(--text-1);
		font-size: 1.2rem;
	}

	.empty-card p {
		margin: 0 0 var(--size-2);
		max-width: 440px;
		font-size: 0.92rem;
	}

	.load-more-wrap {
		display: flex;
		justify-content: center;
		padding-top: var(--size-2);
	}

	.modal-form {
		display: flex;
		flex-direction: column;
		gap: var(--size-3);
	}

	.delete-warning {
		margin: 0;
		line-height: 1.5;
	}

	.delete-sub {
		margin: 0;
		font-size: 0.85rem;
		color: var(--text-2);
	}

	.modal-footer {
		display: flex;
		justify-content: flex-end;
		gap: var(--size-2);
		margin-top: var(--size-2);
	}
</style>
