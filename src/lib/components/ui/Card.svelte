<script lang="ts">
	import type { Snippet } from 'svelte';

	interface Props {
		title?: string;
		children: Snippet;
	}

	let { title, children }: Props = $props();
</script>

<div class="bg-white rounded-[30px] border border-[rgba(14,15,12,0.12)] p-6">
	{#if title}
		<h3 class="text-xl font-semibold text-[#0e0f0c] mb-4">{title}</h3>
	{/if}
	{@render children()}
</div>
