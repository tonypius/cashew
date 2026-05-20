<script lang="ts">
	interface Bill {
		payee: string;
		amount: number;
		nextDate: string;
		cadence: string;
	}

	let { bills = [] }: { bills?: Bill[] } = $props();

	function formatDate(iso: string): string {
		const d = new Date(iso);
		return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
	}
</script>

{#if bills.length === 0}
	<p class="text-center py-4" style="color: var(--color-text-muted);">No upcoming bills detected</p>
{:else}
	<div class="flex gap-3 overflow-x-auto">
		{#each bills as bill}
			<div
				class="flex-shrink-0 min-w-[120px] rounded-xl text-center"
				style="background: var(--color-bg-subtle); padding: 0.75rem 1rem;"
			>
				<p class="text-xs font-medium" style="color: var(--color-text-muted);">{formatDate(bill.nextDate)}</p>
				<p class="text-sm font-semibold mt-1 truncate" style="color: var(--color-text); max-width: 120px;">{bill.payee}</p>
				<p class="text-sm font-bold mt-1" style="color: var(--color-warning);">
					₹{(bill.amount / 100).toLocaleString('en-IN', { maximumFractionDigits: 0 })}
				</p>
			</div>
		{/each}
	</div>
{/if}
