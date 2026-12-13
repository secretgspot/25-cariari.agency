<script>
	import InquiriesManager from '#lib/inquiries/InquiriesManager.svelte';

	/** @type {{ data: import('./$types').PageData }} */
	let { data } = $props();
</script>

<InquiriesManager {data} mode="workspace" />
