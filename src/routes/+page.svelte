<script lang="ts">
	import { goto } from '$app/navigation';
	import { onMount } from 'svelte';

	onMount(() => {
		goto('/analytics', { replaceState: true });
	});
</script>

<p style="color: var(--color-text-muted);">Redirecting to analytics...</p>
