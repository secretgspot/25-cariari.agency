<script>
	import { enhance } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import { page } from '$app/state';
	import Nav from '#lib/Nav.svelte';
	import Icon from '#lib/Icon.svelte';
	import { Button } from '#lib/buttons/index.js';
	import { addToast } from '#lib/toasts/index.js';
	import { tapFeedback } from '#lib/utils/feedback.js';

	/** @type {{ data: import('./$types').PageData }} */
	let { data } = $props();

	let searchQuery = $state('');
	let roleFilter = $state('all'); // 'all' | 'agent' | 'admin' | 'private' | 'suspended'
	let busy = $state(false);

	// Modal states
	let showCreateModal = $state(false);
	let editingUser = $state(null);
	let deletingUser = $state(null);

	// Create form state
	let newEmail = $state('');
	let newFullName = $state('');
	let newPhone = $state('');
	let newRole = $state('agent');

	// Edit form state
	let editEmail = $state('');
	let editFullName = $state('');
	let editPhone = $state('');
	let editRole = $state('agent');
	let editSuspended = $state(false);

	const counts = $derived.by(() => {
		const list = data.users || [];
		return {
			all: list.length,
			agent: list.filter((u) => u.role === 'agent').length,
			admin: list.filter((u) => u.role === 'admin').length,
			private: list.filter((u) => u.role === 'private').length,
			suspended: list.filter((u) => u.suspended).length
		};
	});

	const filteredUsers = $derived.by(() => {
		const q = searchQuery.trim().toLowerCase();
		return (data.users || []).filter((u) => {
			if (roleFilter === 'suspended') {
				if (!u.suspended) return false;
			} else if (roleFilter !== 'all' && u.role !== roleFilter) {
				return false;
			}

			if (!q) return true;
			return (
				u.email.toLowerCase().includes(q) ||
				(u.full_name || '').toLowerCase().includes(q) ||
				(u.phone || '').toLowerCase().includes(q)
			);
		});
	});

	function openCreateModal() {
		newEmail = '';
		newFullName = '';
		newPhone = '';
		newRole = 'agent';
		showCreateModal = true;
	}

	function openEditModal(u) {
		editingUser = u;
		editEmail = u.email;
		editFullName = u.full_name || '';
		editPhone = u.phone || '';
		editRole = u.role;
		editSuspended = Boolean(u.suspended);
	}

	function openDeleteModal(u) {
		deletingUser = u;
	}

	function formatDate(iso) {
		if (!iso) return 'Never';
		return new Date(iso).toLocaleDateString('en-US', {
			year: 'numeric',
			month: 'short',
			day: 'numeric'
		});
	}

	function handleFormEnhance(onSuccessClose) {
		return () => {
			busy = true;
			return async ({ result }) => {
				busy = false;
				if (result.type === 'success') {
					onSuccessClose?.();
					addToast({
						message: result.data?.message || 'Action completed.',
						type: 'success',
						timeout: 3000
					});
					await invalidateAll();
				} else if (result.type === 'failure') {
					addToast({
						message: result.data?.error || 'Operation failed.',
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
		};
	}
</script>

<svelte:head>
	<title>User Management | {page.data.siteSettings?.site_name || 'Cariari Agency'} Admin</title>
</svelte:head>

<Nav fixed />

<main class="users-page">
	<header class="page-header">
		<nav class="admin-breadcrumb" aria-label="Breadcrumb">
			<a href="/admin" class="breadcrumb-link" use:tapFeedback>
				<Icon kind="icon_arrow_left" size="16" />
				<span>Admin Hub</span>
			</a>
			<span class="breadcrumb-sep">/</span>
			<span class="breadcrumb-current">User Management</span>
		</nav>

		<div class="header-main">
			<div>
				<h1 class="gold-text">User Management</h1>
				<p class="header-desc">
					Manage agency agents, administrators, and private user accounts.
				</p>
			</div>

			<div class="header-actions">
				<a
					href="/admin/settings"
					class="access-mode-pill {data.allowPrivateAccess ? 'mode-public' : 'mode-agency'}"
					title="Change in Site Settings"
					use:tapFeedback>
					<span class="dot"></span>
					<span>
						{data.allowPrivateAccess ? 'Private Access: ON' : 'Agency Only Mode'}
					</span>
				</a>
				<Button shadow size="small" onclick={openCreateModal}>
					{#snippet icon()}
						<Icon kind="plus" size="18" />
					{/snippet}
					Add User
				</Button>
			</div>
		</div>
	</header>

	<!-- Filter & Search Bar -->
	<section class="toolbar" aria-label="Filter users">
		<div class="filter-pills">
			<button
				type="button"
				class="filter-pill {roleFilter === 'all' ? 'active' : ''}"
				use:tapFeedback
				onclick={() => (roleFilter = 'all')}>
				All ({counts.all})
			</button>
			<button
				type="button"
				class="filter-pill {roleFilter === 'agent' ? 'active' : ''}"
				use:tapFeedback
				onclick={() => (roleFilter = 'agent')}>
				Agents ({counts.agent})
			</button>
			<button
				type="button"
				class="filter-pill {roleFilter === 'admin' ? 'active' : ''}"
				use:tapFeedback
				onclick={() => (roleFilter = 'admin')}>
				Admins ({counts.admin})
			</button>
			<button
				type="button"
				class="filter-pill {roleFilter === 'private' ? 'active' : ''}"
				use:tapFeedback
				onclick={() => (roleFilter = 'private')}>
				Private ({counts.private})
			</button>
			{#if counts.suspended > 0}
				<button
					type="button"
					class="filter-pill {roleFilter === 'suspended' ? 'active' : ''}"
					use:tapFeedback
					onclick={() => (roleFilter = 'suspended')}>
					Suspended ({counts.suspended})
				</button>
			{/if}
		</div>

		<div class="search-box">
			<input
				type="search"
				placeholder="Search by email, name, or phone..."
				bind:value={searchQuery}
				aria-label="Search users" />
		</div>
	</section>

	<!-- Users Directory -->
	{#if filteredUsers.length === 0}
		<section class="card empty-state">
			<p>No users match the current filter.</p>
		</section>
	{:else}
		<section class="users-grid" aria-label="Users list">
			{#each filteredUsers as u (u.id)}
				<article class="card user-card {u.suspended ? 'is-suspended' : ''}">
					<div class="user-card-top">
						<div class="user-identity">
							<div class="user-name-row">
								<h2 class="user-name">{u.full_name || u.email}</h2>
								{#if u.id === data.currentUserId}
									<span class="self-badge">You</span>
								{/if}
							</div>
							{#if u.full_name}
								<div class="user-email">{u.email}</div>
							{/if}
							{#if u.phone}
								<div class="user-phone">{u.phone}</div>
							{/if}
						</div>

						<div class="user-badges">
							<span class="role-badge role-{u.role}">
								{u.role}
							</span>
							{#if u.suspended}
								<span class="status-badge suspended">Suspended</span>
							{/if}
						</div>
					</div>

					<div class="user-meta">
						<div class="meta-item">
							<span class="meta-label">Properties</span>
							<span class="meta-val">{u.propertyCount}</span>
						</div>
						<div class="meta-item">
							<span class="meta-label">Last Sign-In</span>
							<span class="meta-val">{formatDate(u.last_sign_in_at)}</span>
						</div>
						<div class="meta-item">
							<span class="meta-label">Created</span>
							<span class="meta-val">{formatDate(u.created_at)}</span>
						</div>
					</div>

					<div class="user-actions">
						<Button type="button" size="small" shadow onclick={() => openEditModal(u)}>
							{#snippet icon()}
								<Icon kind="edit" size="16" />
							{/snippet}
							Edit
						</Button>

						{#if u.id !== data.currentUserId}
							<Button type="button" size="small" shadow class="red" onclick={() => openDeleteModal(u)}>
								{#snippet icon()}
									<Icon kind="delete" size="16" />
								{/snippet}
								Delete
							</Button>
						{/if}
					</div>
				</article>
			{/each}
		</section>
	{/if}
</main>

<!-- CREATE USER MODAL -->
{#if showCreateModal}
	<div class="modal-backdrop" role="presentation" onclick={() => !busy && (showCreateModal = false)}>
		<div
			class="modal-card"
			role="dialog"
			aria-modal="true"
			aria-labelledby="create-user-title"
			tabindex="-1"
			onkeydown={(e) => e.key === 'Escape' && !busy && (showCreateModal = false)}
			onclick={(e) => e.stopPropagation()}>
			<div class="modal-header">
				<h2 id="create-user-title">Create New User</h2>
				<button
					type="button"
					class="close-btn"
					aria-label="Close"
					use:tapFeedback
					onclick={() => (showCreateModal = false)}>
					&times;
				</button>
			</div>

			<form
				method="POST"
				action="?/create"
				class="modal-form"
				use:enhance={handleFormEnhance(() => (showCreateModal = false))}>
				<label class="field">
					<span>Email Address *</span>
					<input
						type="email"
						name="email"
						required
						placeholder="agent@cariari.agency"
						bind:value={newEmail} />
				</label>

				<label class="field">
					<span>Full Name</span>
					<input type="text" name="full_name" placeholder="Jane Doe" bind:value={newFullName} />
				</label>

				<label class="field">
					<span>Phone Number</span>
					<input type="tel" name="phone" placeholder="+506 8888-8888" bind:value={newPhone} />
				</label>

				<label class="field">
					<span>Role *</span>
					<select name="role" bind:value={newRole}>
						<option value="agent">Agent (Agency Realtor)</option>
						<option value="admin">Admin (Full Control)</option>
						<option value="private">Private User</option>
					</select>
				</label>

				<div class="modal-footer">
					<Button
						type="button"
						size="small"
						disabled={busy}
						onclick={() => (showCreateModal = false)}>
						{#snippet icon()}
							<Icon kind="cancel" size="16" />
						{/snippet}
						Cancel
					</Button>
					<Button type="submit" shadow size="small" loading={busy} disabled={busy}>
						{#snippet icon()}
							<Icon kind="save" size="18" />
						{/snippet}
						Create User
					</Button>
				</div>
			</form>
		</div>
	</div>
{/if}

<!-- EDIT USER MODAL -->
{#if editingUser}
	<div class="modal-backdrop" role="presentation" onclick={() => !busy && (editingUser = null)}>
		<div
			class="modal-card"
			role="dialog"
			aria-modal="true"
			aria-labelledby="edit-user-title"
			tabindex="-1"
			onkeydown={(e) => e.key === 'Escape' && !busy && (editingUser = null)}
			onclick={(e) => e.stopPropagation()}>
			<div class="modal-header">
				<h2 id="edit-user-title">Modify User</h2>
				<button
					type="button"
					class="close-btn"
					aria-label="Close"
					use:tapFeedback
					onclick={() => (editingUser = null)}>
					&times;
				</button>
			</div>

			<form
				method="POST"
				action="?/update"
				class="modal-form"
				use:enhance={handleFormEnhance(() => (editingUser = null))}>
				<input type="hidden" name="id" value={editingUser.id} />

				<label class="field">
					<span>Email Address *</span>
					<input type="email" name="email" required bind:value={editEmail} />
				</label>

				<label class="field">
					<span>Full Name</span>
					<input type="text" name="full_name" bind:value={editFullName} />
				</label>

				<label class="field">
					<span>Phone Number</span>
					<input type="tel" name="phone" bind:value={editPhone} />
				</label>

				<label class="field">
					<span>Role</span>
					<select
						name="role"
						bind:value={editRole}
						disabled={editingUser.id === data.currentUserId}>
						<option value="agent">Agent (Agency Realtor)</option>
						<option value="admin">Admin (Full Control)</option>
						<option value="private">Private User</option>
					</select>
					{#if editingUser.id === data.currentUserId}
						<input type="hidden" name="role" value={editRole} />
						<small class="field-note">You cannot change your own Administrator role.</small>
					{/if}
				</label>

				{#if editingUser.id !== data.currentUserId}
					<label class="checkbox-field">
						<input
							type="checkbox"
							name="suspended"
							value="true"
							bind:checked={editSuspended} />
						<span>Suspend account (blocks sign-in and property editing)</span>
					</label>
				{/if}

				<div class="modal-footer">
					<Button
						type="button"
						size="small"
						disabled={busy}
						onclick={() => (editingUser = null)}>
						{#snippet icon()}
							<Icon kind="cancel" size="16" />
						{/snippet}
						Cancel
					</Button>
					<Button type="submit" shadow size="small" loading={busy} disabled={busy}>
						{#snippet icon()}
							<Icon kind="save" size="18" />
						{/snippet}
						Save Changes
					</Button>
				</div>
			</form>
		</div>
	</div>
{/if}

<!-- DELETE USER MODAL -->
{#if deletingUser}
	<div class="modal-backdrop" role="presentation" onclick={() => !busy && (deletingUser = null)}>
		<div
			class="modal-card danger-modal"
			role="dialog"
			aria-modal="true"
			aria-labelledby="delete-user-title"
			tabindex="-1"
			onkeydown={(e) => e.key === 'Escape' && !busy && (deletingUser = null)}
			onclick={(e) => e.stopPropagation()}>
			<div class="modal-header">
				<h2 id="delete-user-title">Delete User Account</h2>
				<button
					type="button"
					class="close-btn"
					aria-label="Close"
					use:tapFeedback
					onclick={() => (deletingUser = null)}>
					&times;
				</button>
			</div>

			<div class="delete-body">
				<p>
					Are you sure you want to permanently delete
					<strong>{deletingUser.full_name || deletingUser.email}</strong>
					({deletingUser.email})?
				</p>

				{#if deletingUser.propertyCount > 0}
					<div class="reassign-notice">
						<strong>Property Reassignment:</strong> This user currently owns
						<strong>{deletingUser.propertyCount}</strong>
						{deletingUser.propertyCount === 1 ? 'property' : 'properties'}. All of their listings
						and photos will be automatically reassigned to your Admin account before deletion.
					</div>
				{:else}
					<p class="muted-note">This user currently has no properties listed.</p>
				{/if}
			</div>

			<form
				method="POST"
				action="?/delete"
				use:enhance={handleFormEnhance(() => (deletingUser = null))}>
				<input type="hidden" name="id" value={deletingUser.id} />
				<div class="modal-footer">
					<Button
						type="button"
						size="small"
						disabled={busy}
						onclick={() => (deletingUser = null)}>
						{#snippet icon()}
							<Icon kind="cancel" size="16" />
						{/snippet}
						Cancel
					</Button>
					<Button
						type="submit"
						class="red"
						shadow
						size="small"
						loading={busy}
						disabled={busy}>
						{#snippet icon()}
							<Icon kind="delete" size="18" />
						{/snippet}
						Delete User
					</Button>
				</div>
			</form>
		</div>
	</div>
{/if}

<style>
	.users-page {
		max-width: 1200px;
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
		gap: var(--size-3);
		border-bottom: 1px solid var(--surface-3);
		padding-bottom: var(--size-5);
	}

	.admin-breadcrumb {
		display: inline-flex;
		align-items: center;
		gap: var(--size-2);
		font-size: 0.9rem;
	}

	.breadcrumb-link {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		color: var(--text-2);
		text-decoration: none;
		font-weight: 600;
		transition: color var(--transition);

		&:hover {
			color: var(--accent);
		}
	}

	.breadcrumb-sep {
		color: var(--surface-4);
	}

	.breadcrumb-current {
		color: var(--text-1);
		font-weight: 600;
	}

	.header-main {
		display: flex;
		align-items: flex-end;
		justify-content: space-between;
		flex-wrap: wrap;
		gap: var(--size-4);
	}

	h1 {
		font-size: clamp(1.75rem, 5vw, 2.5rem);
		font-weight: 700;
		line-height: 1.2;
		margin: var(--size-1) 0;
	}

	.header-desc {
		font-size: 1rem;
		color: var(--text-2);
		margin: 0;
	}

	.gold-text {
		background-image: var(--gold-text);
		-webkit-background-clip: text;
		background-clip: text;
		-webkit-text-fill-color: transparent;
	}

	.header-actions {
		display: flex;
		align-items: center;
		gap: var(--size-3);
		flex-wrap: wrap;
	}

	.access-mode-pill {
		display: inline-flex;
		align-items: center;
		gap: 8px;
		padding: 6px 12px;
		border-radius: var(--radius-round);
		font-size: 0.8rem;
		font-weight: 600;
		text-decoration: none;
		border: 1px solid var(--surface-3);
		background: var(--surface-2);
		color: var(--text-1);
		transition: border-color var(--transition);

		.dot {
			width: 8px;
			height: 8px;
			border-radius: 50%;
		}

		&.mode-public .dot {
			background: #4caf50;
		}

		&.mode-agency {
			border-color: rgba(212, 175, 55, 0.4);
			.dot {
				background: var(--accent);
			}
		}

		&:hover {
			border-color: var(--accent);
		}
	}

	/* Toolbar */
	.toolbar {
		display: flex;
		align-items: center;
		justify-content: space-between;
		flex-wrap: wrap;
		gap: var(--size-3);
	}

	.filter-pills {
		display: flex;
		flex-wrap: wrap;
		gap: var(--size-2);
	}

	.filter-pill {
		background: var(--surface-2);
		border: 1px solid var(--surface-3);
		color: var(--text-2);
		padding: 6px 14px;
		border-radius: var(--radius-round);
		font-size: 0.85rem;
		font-weight: 600;
		cursor: pointer;
		transition: all var(--transition);

		&:hover {
			color: var(--text-1);
			border-color: var(--surface-4);
		}

		&.active {
			background: var(--accent);
			color: #121214;
			border-color: var(--accent);
		}
	}

	.search-box {
		flex: 1 1 240px;
		max-width: 340px;

		input {
			width: 100%;
			box-sizing: border-box;
			padding: 8px 14px;
			border-radius: var(--radius-2);
			border: 1px solid var(--surface-3);
			background: var(--surface-2);
			color: var(--text-1);
			font-size: 0.9rem;
		}
	}

	/* Users Grid */
	.users-grid {
		display: grid;
		grid-template-columns: 1fr;
		gap: var(--size-4);
		width: 100%;
		min-width: 0;
	}

	@media (min-width: 680px) {
		.users-grid {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}

	@media (min-width: 1040px) {
		.users-grid {
			grid-template-columns: repeat(3, minmax(0, 1fr));
		}
	}

	.card {
		background: var(--surface-1);
		border: 1px solid var(--surface-3);
		border-radius: var(--radius-3);
		padding: var(--size-4);
		box-shadow: var(--shadow-1);
		min-width: 0;
		box-sizing: border-box;
	}

	.user-card {
		display: flex;
		flex-direction: column;
		justify-content: space-between;
		gap: var(--size-4);
		transition: border-color var(--transition);

		&:hover {
			border-color: var(--surface-4);
		}

		&.is-suspended {
			opacity: 0.72;
			border-color: rgba(211, 47, 47, 0.4);
		}
	}

	.user-card-top {
		display: flex;
		justify-content: space-between;
		align-items: flex-start;
		gap: var(--size-3);
	}

	.user-identity {
		min-width: 0;
		flex: 1;
	}

	.user-name-row {
		display: flex;
		align-items: center;
		gap: 8px;
		flex-wrap: wrap;
	}

	.user-name {
		font-size: 1.05rem;
		font-weight: 700;
		margin: 0;
		word-break: break-word;
	}

	.self-badge {
		font-size: 0.7rem;
		font-weight: 700;
		text-transform: uppercase;
		padding: 2px 7px;
		border-radius: var(--radius-round);
		background: rgba(212, 175, 55, 0.16);
		color: var(--accent);
	}

	.user-email,
	.user-phone {
		font-size: 0.85rem;
		color: var(--text-2);
		word-break: break-all;
		margin-top: 2px;
	}

	.user-badges {
		display: flex;
		flex-direction: column;
		align-items: flex-end;
		gap: 4px;
		flex-shrink: 0;
	}

	.role-badge {
		padding: 3px 10px;
		border-radius: var(--radius-round);
		font-size: 0.75rem;
		font-weight: 700;
		text-transform: uppercase;
		letter-spacing: 0.5px;

		&.role-admin {
			background: rgba(212, 175, 55, 0.18);
			color: var(--accent);
			border: 1px solid rgba(212, 175, 55, 0.4);
		}

		&.role-agent {
			background: rgba(33, 150, 243, 0.16);
			color: #64b5f6;
			border: 1px solid rgba(33, 150, 243, 0.35);
		}

		&.role-private {
			background: var(--surface-2);
			color: var(--text-2);
			border: 1px solid var(--surface-3);
		}
	}

	.status-badge.suspended {
		padding: 2px 8px;
		border-radius: var(--radius-round);
		font-size: 0.7rem;
		font-weight: 700;
		text-transform: uppercase;
		background: rgba(211, 47, 47, 0.18);
		color: #ef5350;
		border: 1px solid rgba(211, 47, 47, 0.4);
	}

	.user-meta {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: var(--size-2);
		padding: var(--size-3) 0;
		border-top: 1px solid var(--surface-3);
		border-bottom: 1px solid var(--surface-3);
	}

	.meta-item {
		display: flex;
		flex-direction: column;
		gap: 2px;
		min-width: 0;
	}

	.meta-label {
		font-size: 0.72rem;
		text-transform: uppercase;
		color: var(--text-2);
		letter-spacing: 0.4px;
	}

	.meta-val {
		font-size: 0.85rem;
		font-weight: 600;
		color: var(--text-1);
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}

	.user-actions {
		display: flex;
		justify-content: flex-end;
		gap: var(--size-2);
	}

	.empty-state {
		text-align: center;
		padding: var(--size-6);
		color: var(--text-2);
	}

	/* Modals */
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
		max-width: 460px;
		background: var(--surface-1);
		border: 1px solid var(--surface-3);
		border-radius: var(--radius-3);
		padding: var(--size-5);
		box-shadow: var(--shadow-4);
		display: flex;
		flex-direction: column;
		gap: var(--size-4);
		box-sizing: border-box;
	}

	.danger-modal {
		border-color: rgba(211, 47, 47, 0.45);
	}

	.modal-header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		border-bottom: 1px solid var(--surface-3);
		padding-bottom: var(--size-3);

		h2 {
			margin: 0;
			font-size: 1.25rem;
			font-weight: 700;
		}
	}

	.close-btn {
		background: transparent;
		border: none;
		color: var(--text-2);
		font-size: 1.5rem;
		line-height: 1;
		cursor: pointer;
		padding: 0 4px;

		&:hover {
			color: var(--text-1);
		}
	}

	.modal-form {
		display: flex;
		flex-direction: column;
		gap: var(--size-3);
	}

	.field {
		display: flex;
		flex-direction: column;
		gap: 6px;
		font-size: 0.9rem;
		font-weight: 600;

		input,
		select {
			width: 100%;
			box-sizing: border-box;
			padding: 10px 12px;
			border-radius: var(--radius-2);
			border: 1px solid var(--surface-3);
			background: var(--surface-2);
			color: var(--text-1);
			font-size: 0.95rem;
		}
	}

	.field-note {
		font-size: 0.8rem;
		font-weight: 400;
		color: var(--text-2);
	}

	.checkbox-field {
		display: flex;
		align-items: center;
		gap: 10px;
		font-size: 0.9rem;
		color: var(--text-1);
		margin-top: 4px;
		cursor: pointer;
	}

	.delete-body {
		display: flex;
		flex-direction: column;
		gap: var(--size-3);
		font-size: 0.95rem;
		line-height: 1.5;

		p {
			margin: 0;
		}
	}

	.reassign-notice {
		padding: var(--size-3);
		border-radius: var(--radius-2);
		background: rgba(212, 175, 55, 0.1);
		border: 1px solid rgba(212, 175, 55, 0.35);
		font-size: 0.9rem;
		color: var(--text-1);
	}

	.muted-note {
		color: var(--text-2);
		font-size: 0.9rem;
	}

	.modal-footer {
		display: flex;
		justify-content: flex-end;
		align-items: center;
		gap: var(--size-3);
		padding-top: var(--size-3);
		border-top: 1px solid var(--surface-3);
		margin-top: var(--size-2);
	}

</style>
