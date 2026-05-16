<script lang="ts">
	import type { Snippet } from 'svelte';

	interface Props {
		variant?: 'success' | 'warning' | 'danger' | 'neutral';
		children: Snippet;
	}

	let { variant = 'neutral', children }: Props = $props();

	const colors = {
		success: 'bg-[#e2f6d5] text-[#054d28]',
		warning: 'bg-[#fff3cd] text-[#856404]',
		danger: 'bg-[#fde2e2] text-[#d03238]',
		neutral: 'bg-[#e8ebe6] text-[#454745]'
	};
</script>

<span class="inline-flex items-center rounded-full px-3 py-1 text-xs font-medium {colors[variant]}">
	{@render children()}
</span>
