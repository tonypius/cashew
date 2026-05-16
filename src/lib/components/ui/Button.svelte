<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { HTMLButtonAttributes } from 'svelte/elements';

	interface Props extends HTMLButtonAttributes {
		variant?: 'primary' | 'secondary' | 'danger';
		children: Snippet;
	}

	let { variant = 'primary', children, ...rest }: Props = $props();

	const base = 'inline-flex items-center justify-center font-semibold rounded-full px-5 py-2 transition-transform cursor-pointer';
	const variants = {
		primary: 'bg-[#9fe870] text-[#163300] hover:scale-105 active:scale-95',
		secondary: 'bg-[rgba(22,51,0,0.08)] text-[#0e0f0c] hover:scale-105 active:scale-95',
		danger: 'bg-[#d03238] text-white hover:scale-105 active:scale-95'
	};
</script>

<button class="{base} {variants[variant]}" {...rest}>
	{@render children()}
</button>
