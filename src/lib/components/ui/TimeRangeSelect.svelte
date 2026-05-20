<script lang="ts">
	interface Props {
		value?: string;
		onchange?: (value: string) => void;
	}

	let { value = $bindable('6M'), onchange }: Props = $props();

	const options = ['3M', '6M', '1Y', '3Y', '5Y', 'FY', 'All'];

	function select(option: string) {
		value = option;
		onchange?.(option);
	}
</script>

<div class="flex flex-wrap gap-2">
	{#each options as option (option)}
		<button
			class="time-range-pill"
			class:active={value === option}
			onclick={() => select(option)}
			type="button"
		>
			{option}
		</button>
	{/each}
</div>

<style>
	.time-range-pill {
		padding: 0.375rem 0.875rem;
		border-radius: 9999px;
		font-size: 0.8125rem;
		font-weight: 500;
		border: none;
		cursor: pointer;
		transition: background-color 0.15s, color 0.15s;
		background-color: var(--color-bg-subtle);
		color: var(--color-text-secondary);
	}

	.time-range-pill:hover {
		background-color: var(--color-accent-hover);
	}

	.time-range-pill.active {
		background-color: var(--color-accent);
		color: var(--color-accent-text);
		font-weight: 600;
	}
</style>
