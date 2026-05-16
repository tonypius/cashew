<script lang="ts">
	import favicon from '$lib/assets/favicon.svg';
	import '../app.css';

	let { children } = $props();

	const navItems = [
		{ href: '/', label: 'Dashboard' },
		{ href: '/import', label: 'Import' },
		{ href: '/transactions', label: 'Transactions' },
		{ href: '/review', label: 'Review' },
		{ href: '/rules', label: 'Rules' },
		{ href: '/settings', label: 'Settings' },
		{ href: '/ledger', label: 'Ledger' }
	];
</script>

<svelte:head>
	<link rel="icon" href={favicon} />
</svelte:head>

<div class="min-h-screen bg-white text-[#0e0f0c]">
	<nav class="border-b border-[rgba(14,15,12,0.12)] px-6 py-4">
		<div class="flex items-center justify-between max-w-7xl mx-auto">
			<a href="/" class="text-2xl font-black text-[#0e0f0c]" style="font-feature-settings: 'calt'">
				Cashew
			</a>
			<div class="flex gap-1">
				{#each navItems as item}
					<a
						href={item.href}
						class="px-4 py-2 rounded-full text-sm font-semibold text-[#454745] hover:bg-[rgba(211,242,192,0.4)] transition-colors"
					>
						{item.label}
					</a>
				{/each}
			</div>
		</div>
	</nav>
	<main class="max-w-7xl mx-auto px-6 py-8">
		{@render children()}
	</main>
</div>
