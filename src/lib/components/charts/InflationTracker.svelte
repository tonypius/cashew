<script lang="ts">
	import { Chart } from 'chart.js/auto';

	interface Props {
		data: { category: string; month: string; amount: number; movingAvg: number }[];
	}

	let { data }: Props = $props();
	let rawData = $derived(JSON.parse(JSON.stringify(data)) as Props['data']);
	let canvas: HTMLCanvasElement | undefined = $state();
	let chart: Chart | null = null;
	let activeCategory = $state('');

	function formatINR(paisa: number): string {
		return '₹' + (Math.abs(paisa) / 100).toLocaleString('en-IN', { maximumFractionDigits: 0 });
	}

	let categories = $derived(() => {
		const cats = [...new Set(rawData.map((d) => d.category))];
		return cats.slice(0, 8);
	});

	$effect(() => {
		const cats = categories();
		if (cats.length > 0 && !cats.includes(activeCategory)) {
			activeCategory = cats[0];
		}
	});

	let filteredData = $derived(() => {
		if (!activeCategory) return [];
		return rawData.filter((d) => d.category === activeCategory);
	});

	let pctChange = $derived(() => {
		const fd = filteredData();
		if (fd.length < 2) return null;
		const first = fd[0].amount;
		const last = fd[fd.length - 1].amount;
		if (first === 0) return null;
		return ((last - first) / first) * 100;
	});

	let chartConfig = $derived(() => {
		const fd = filteredData();
		const labels = fd.map((d) => d.month);
		const amounts = fd.map((d) => d.amount);
		const movingAvgs = fd.map((d) => d.movingAvg);

		return {
			labels,
			datasets: [
				{
					label: 'Monthly',
					data: amounts,
					borderColor: 'rgba(134,134,133,0.5)',
					borderWidth: 1.5,
					pointRadius: 0,
					fill: false,
					tension: 0
				},
				{
					label: '6M Moving Avg',
					data: movingAvgs,
					borderColor: '#9fe870',
					borderWidth: 2.5,
					pointRadius: 0,
					fill: false,
					tension: 0.3
				}
			]
		};
	});

	$effect(() => {
		if (!canvas || !activeCategory) return;

		const { labels, datasets } = chartConfig();

		if (chart) {
			chart.data.labels = labels;
			chart.data.datasets = datasets;
			chart.update();
		} else {
			chart = new Chart(canvas, {
				type: 'line',
				data: { labels, datasets },
				options: {
					responsive: true,
					maintainAspectRatio: false,
					interaction: {
						mode: 'index',
						intersect: false
					},
					plugins: {
						legend: {
							position: 'top',
							labels: {
								color: 'var(--color-text-secondary, #c8c8c6)',
								usePointStyle: true,
								pointStyle: 'line',
								font: { size: 11 }
							}
						},
						tooltip: {
							callbacks: {
								label: (ctx: any) => {
									const val = ctx.parsed.y;
									if (val == null) return '';
									return `${ctx.dataset.label}: ${formatINR(val)}`;
								}
							}
						}
					},
					scales: {
						x: {
							grid: { color: 'rgba(14,15,12,0.06)' },
							ticks: { color: '#868685', font: { size: 11 } }
						},
						y: {
							grid: { color: 'rgba(14,15,12,0.06)' },
							ticks: {
								color: '#868685',
								font: { size: 11 },
								callback: (value: any) => formatINR(value)
							}
						}
					}
				}
			});
		}
	});

	$effect(() => {
		return () => {
			if (chart) {
				chart.destroy();
				chart = null;
			}
		};
	});
</script>

<div>
	{#if categories().length > 0}
		<div class="category-pills">
			{#each categories() as cat (cat)}
				<button
					class="pill"
					class:active={activeCategory === cat}
					onclick={() => activeCategory = cat}
					type="button"
				>
					{cat}
				</button>
			{/each}
		</div>
	{/if}

	{#if pctChange() !== null}
		<div class="pct-label">
			<span class:positive={pctChange()! >= 0} class:negative={pctChange()! < 0}>
				{pctChange()! >= 0 ? '+' : ''}{pctChange()!.toFixed(1)}%
			</span>
		</div>
	{/if}

	<div style="height: 200px; position: relative;">
		<canvas bind:this={canvas}></canvas>
	</div>
</div>

<style>
	.category-pills {
		display: flex;
		flex-wrap: wrap;
		gap: 0.375rem;
		margin-bottom: 0.75rem;
	}

	.pill {
		padding: 0.25rem 0.625rem;
		border-radius: 9999px;
		font-size: 0.75rem;
		font-weight: 500;
		border: none;
		cursor: pointer;
		transition: background-color 0.15s, color 0.15s;
		background-color: var(--color-bg-subtle, #2a2b28);
		color: var(--color-text-secondary, #c8c8c6);
	}

	.pill:hover {
		background-color: var(--color-accent-hover, #3a3b38);
	}

	.pill.active {
		background-color: var(--color-accent, #9fe870);
		color: var(--color-accent-text, #1e1f1c);
		font-weight: 600;
	}

	.pct-label {
		text-align: right;
		margin-bottom: 0.25rem;
		font-size: 0.8125rem;
		font-weight: 600;
	}

	.positive {
		color: var(--color-danger, #f87171);
	}

	.negative {
		color: var(--color-positive, #4ade80);
	}
</style>
