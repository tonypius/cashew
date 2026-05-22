<script lang="ts">
	import { Chart } from 'chart.js/auto';

	interface Props {
		data: { year: number; month: number; total: number }[];
	}

	let { data }: Props = $props();
	let rawData = $derived(JSON.parse(JSON.stringify(data)) as Props['data']);
	let canvas: HTMLCanvasElement | undefined = $state();
	let chart: Chart | null = null;

	function formatINR(paisa: number): string {
		return '₹' + (Math.abs(paisa) / 100).toLocaleString('en-IN', { maximumFractionDigits: 0 });
	}

	const monthLabels = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
	const palette = ['#818cf8', '#38bdf8', '#fbbf24', '#f87171', '#9fe870', '#a78bfa'];

	let chartConfig = $derived.by(() => {
		const yearSet = new Set<number>();
		for (const d of rawData) {
			yearSet.add(d.year);
		}
		const years = [...yearSet].sort();
		const latestYear = years[years.length - 1];

		const datasets = years.map((year, i) => {
			const yearData = rawData.filter((d) => d.year === year);
			const monthValues: (number | null)[] = monthLabels.map((_, mi) => {
				const match = yearData.find((d) => d.month === mi + 1);
				return match ? match.total : null;
			});

			const isLatest = year === latestYear;
			return {
				label: String(year),
				data: monthValues,
				borderColor: palette[i % palette.length],
				borderWidth: isLatest ? 3 : 1.5,
				pointRadius: isLatest ? 4 : 0,
				pointHoverRadius: isLatest ? 6 : 3,
				fill: false,
				tension: 0.3,
				spanGaps: true
			};
		});

		return { datasets };
	});

	$effect(() => {
		if (!canvas) return;

		const { datasets } = chartConfig;

		if (chart) {
			chart.data.datasets = datasets;
			chart.update();
		} else {
			chart = new Chart(canvas, {
				type: 'line',
				data: {
					labels: monthLabels,
					datasets
				},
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

<div style="height: 250px; position: relative;">
	<canvas bind:this={canvas}></canvas>
</div>
