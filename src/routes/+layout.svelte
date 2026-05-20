<script lang="ts">
	import favicon from '$lib/assets/favicon.svg';
	import '../app.css';

	let { children } = $props();

	const navItems = [
		{ href: '/', label: 'Dashboard' },
		{ href: '/analytics', label: 'Analytics' },
		{ href: '/import', label: 'Import' },
		{ href: '/transactions', label: 'Transactions' },
		{ href: '/review', label: 'Review' },
		{ href: '/rules', label: 'Rules' },
		{ href: '/settings', label: 'Settings' },
		{ href: '/ledger', label: 'Ledger' }
	];

	let darkMode = $state(false);
	let mobileMenuOpen = $state(false);

	$effect(() => {
		const stored = localStorage.getItem('cashew-dark-mode');
		if (stored !== null) {
			darkMode = stored === 'true';
		} else {
			darkMode = window.matchMedia('(prefers-color-scheme: dark)').matches;
		}
	});

	$effect(() => {
		document.documentElement.classList.toggle('dark', darkMode);
	});
</script>

<svelte:head>
	<link rel="icon" href={favicon} />
	<meta name="viewport" content="width=device-width, initial-scale=1" />
</svelte:head>

<div class="min-h-screen transition-colors duration-200" style="background-color: var(--color-bg); color: var(--color-text);">
	<!-- Desktop nav -->
	<nav class="hidden sm:block border-b px-6 py-4" style="border-color: var(--color-border);">
		<div class="flex items-center justify-between max-w-7xl mx-auto">
			<a href="/" class="text-2xl font-black" style="font-feature-settings: 'calt'; color: var(--color-text);">
				Cashew
			</a>
			<div class="flex items-center gap-1">
				{#each navItems as item}
					<a
						href={item.href}
						class="px-4 py-2 rounded-full text-sm font-semibold transition-colors"
						style="color: var(--color-text-secondary);"
						onmouseover={(e) => (e.currentTarget.style.backgroundColor = 'var(--color-accent-hover)')}
						onmouseout={(e) => (e.currentTarget.style.backgroundColor = '')}
					>
						{item.label}
					</a>
				{/each}
				<button
					onclick={() => {
						darkMode = !darkMode;
						localStorage.setItem('cashew-dark-mode', String(darkMode));
					}}
					class="ml-2 p-2 rounded-full text-sm transition-colors"
					style="color: var(--color-text-secondary);"
					aria-label="Toggle dark mode"
				>
					{darkMode ? '☀' : '☾'}
				</button>
			</div>
		</div>
	</nav>

	<!-- Mobile bottom nav -->
	<nav
		class="sm:hidden fixed bottom-0 left-0 right-0 z-50 border-t flex justify-around py-2 px-1"
		style="background-color: var(--color-bg); border-color: var(--color-border);"
	>
		{#each [
			{ href: '/', label: 'Home', icon: '▣' },
				{ href: '/analytics', label: 'Analytics', icon: '◈' },
			{ href: '/import', label: 'Import', icon: '↑' },
			{ href: '/transactions', label: 'Txns', icon: '▤' },
			{ href: '/review', label: 'Review', icon: '◎' },
			{ href: '/settings', label: 'More', icon: '⋯' }
		] as item}
			<a
				href={item.href}
				class="flex flex-col items-center gap-0.5 px-2 py-1 rounded-lg text-xs transition-colors"
				style="color: var(--color-text-secondary);"
			>
				<span class="text-lg">{item.icon}</span>
				<span>{item.label}</span>
			</a>
		{/each}
	</nav>

	<main class="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8 pb-24 sm:pb-8">
		{@render children()}
	</main>
</div>
