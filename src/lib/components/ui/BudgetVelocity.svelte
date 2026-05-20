<script lang="ts">
	interface Props {
		data: { category: string; spent: number; budget: number; projected: number; daysRemaining: number }[];
		totalBudget?: number;
	}
	let { data, totalBudget = 0 }: Props = $props();

	const totalSpent = $derived(data.reduce((s, d) => s + d.spent, 0));
	const totalProjected = $derived(data.reduce((s, d) => s + d.projected, 0));
	const overUnder = $derived(totalBudget > 0 ? totalProjected - totalBudget : 0);
	const isOver = $derived(overUnder > 0);

	const topCategories = $derived(
		data
			.slice()
			.sort((a, b) => b.projected - a.projected)
			.slice(0, 5)
	);

	function formatINR(paisa: number): string {
		const abs = Math.abs(paisa);
		const formatted = (abs / 100).toLocaleString('en-IN', { maximumFractionDigits: 0 });
		return (paisa < 0 ? '-' : '') + '₹' + formatted;
	}

	function stripPrefix(name: string): string {
		return name.replace(/^Expenses:\s*/, '');
	}

	function progressPercent(): number {
		if (totalBudget <= 0) return 0;
		return Math.min(Math.round((totalSpent / totalBudget) * 100), 100);
	}
</script>

<div class="space-y-4">
	<!-- Summary bar -->
	<div class="flex flex-col sm:flex-row gap-4">
		<!-- Left: progress bar -->
		<div class="flex-1">
			<div class="flex justify-between items-baseline mb-1">
				<span class="text-xs" style="color: var(--color-text-muted);">Month-to-date</span>
				<span class="text-sm font-semibold" style="color: var(--color-text);">{formatINR(totalSpent)}</span>
			</div>
			<div class="w-full rounded-full h-2" style="background: var(--color-bg-subtle);">
				<div
					class="h-2 rounded-full transition-all"
					style="width: {progressPercent()}%; background-color: {isOver ? 'var(--color-danger)' : 'var(--color-positive)'};"
				></div>
			</div>
			<div class="flex justify-between mt-1">
				<span class="text-xs" style="color: var(--color-positive);">Spent</span>
				<span class="text-xs" style="color: var(--color-danger);">Projected: {formatINR(totalProjected)}</span>
			</div>
		</div>

		<!-- Right: status card -->
		<div
			class="rounded-xl px-4 py-3 text-center min-w-[140px]"
			style="background-color: {isOver ? 'rgba(220, 38, 38, 0.08)' : 'rgba(34, 197, 94, 0.08)'};"
		>
			{#if isOver}
				<p class="text-xs font-medium" style="color: var(--color-danger);">Projected Over</p>
				<p class="text-lg font-bold" style="color: var(--color-danger);">{formatINR(overUnder)}</p>
			{:else}
				<p class="text-xs font-medium" style="color: var(--color-positive);">On Track</p>
				<p class="text-lg font-bold" style="color: var(--color-positive);">{formatINR(Math.abs(overUnder))}</p>
			{/if}
		</div>
	</div>

	<!-- Per-category breakdown -->
	{#if topCategories.length > 0}
		<div class="space-y-3 pt-2" style="border-top: 1px solid var(--color-border);">
			{#each topCategories as cat}
				{@const pace = cat.budget > 0 ? cat.projected / cat.budget : 0}
				{@const barColor = pace > 1.1 ? 'var(--color-danger)' : pace > 0.9 ? 'var(--color-warning)' : 'var(--color-positive)'}
				{@const barWidth = Math.min(pace * 100, 100)}
				<div>
					<div class="flex justify-between items-baseline mb-0.5">
						<span class="text-sm" style="color: var(--color-text);">{stripPrefix(cat.category)}</span>
						<span class="text-xs" style="color: var(--color-text-muted);">{formatINR(cat.spent)} &rarr; {formatINR(cat.projected)}</span>
					</div>
					<div class="w-full rounded-full" style="height: 1.5px; background: var(--color-bg-subtle);">
						<div class="rounded-full transition-all" style="height: 1.5px; width: {barWidth}%; background-color: {barColor};"></div>
					</div>
				</div>
			{/each}
		</div>
	{/if}
</div>
