<script lang="ts">
	interface Alert {
		type: 'spike' | 'large' | 'new_vendor';
		message: string;
		details: string;
	}

	interface Props {
		alerts: Alert[];
	}

	let { alerts }: Props = $props();

	let visibleMessages = $derived(alerts.slice(0, 3));
	let overflowCount = $derived(Math.max(0, alerts.length - 3));
</script>

{#if alerts.length > 0}
	<div class="alert-bar">
		<div class="alert-content">
			<span class="alert-label">{alerts.length} Alert{alerts.length !== 1 ? 's' : ''}</span>
			<span class="alert-messages">
				{#each visibleMessages as alert, i}
					{alert.message}{#if i < visibleMessages.length - 1} · {/if}
				{/each}
				{#if overflowCount > 0}
					&nbsp;+{overflowCount} more
				{/if}
			</span>
		</div>
		<a href="/analytics" class="alert-link">View all &rarr;</a>
	</div>
{/if}

<style>
	.alert-bar {
		display: flex;
		align-items: center;
		justify-content: space-between;
		width: 100%;
		padding: 0.625rem 1rem;
		border-radius: 0.75rem;
		border: 1px solid var(--color-danger);
		background-color: var(--color-bg-subtle);
		gap: 1rem;
	}

	.alert-content {
		display: flex;
		align-items: center;
		gap: 0.75rem;
		min-width: 0;
		flex: 1;
	}

	.alert-label {
		flex-shrink: 0;
		padding: 0.25rem 0.625rem;
		border-radius: 9999px;
		font-size: 0.75rem;
		font-weight: 600;
		background-color: var(--color-danger);
		color: #fff;
	}

	.alert-messages {
		font-size: 0.8125rem;
		color: var(--color-text-secondary);
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}

	.alert-link {
		flex-shrink: 0;
		font-size: 0.8125rem;
		font-weight: 500;
		color: var(--color-danger);
		text-decoration: none;
		white-space: nowrap;
	}

	.alert-link:hover {
		text-decoration: underline;
	}
</style>
