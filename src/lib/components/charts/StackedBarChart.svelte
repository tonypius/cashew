<script lang="ts">
	import { Chart } from 'chart.js/auto';

	interface Props {
		data: { month: string; categories: Record<string, number> }[];
	}

	let { data }: Props = $props();
	let rawData = $derived(JSON.parse(JSON.stringify(data)) as Props['data']);
	let canvas: HTMLCanvasElement | undefined = $state();
	let chart: Chart | null = null;

	const COLORS = ['#9fe870', '#fbbf24', '#818cf8', '#f87171', '#38bdf8', '#a78bfa', '#fb923c', '#4ade80'];
	const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

	function formatINR(paisa: number): string {
		return '₹' + (Math.abs(paisa) / 100).toLocaleString('en-IN', { maximumFractionDigits: 0 });
	}

	function formatMonthLabel(monthStr: string): string {
		const [year, month] = monthStr.split('-');
		return `${monthNames[parseInt(month) - 1]} ${year.slice(2)}`;
	}

	$effect(() => {
		if (!canvas) return;
		if (rawData.length === 0) return;

		// Collect all unique category names in order of first appearance
		const categorySet = new Set<string>();
		for (const row of rawData) {
			for (const cat of Object.keys(row.categories)) {
				if (!categorySet.has(cat)) categorySet.add(cat);
			}
		}
		const categories = Array.from(categorySet);

		const labels = rawData.map((d) => formatMonthLabel(d.month));
		const datasets = categories.map((cat, i) => ({
			label: cat.split(':').pop() || cat,
			data: rawData.map((d) => d.categories[cat] ?? 0),
			backgroundColor: COLORS[i % COLORS.length],
			borderWidth: 0
		}));

		// Destroy and recreate on data change
		if (chart) {
			chart.destroy();
			chart = null;
		}

		chart = new Chart(canvas, {
			type: 'bar',
			data: { labels, datasets },
			options: {
				responsive: true,
				maintainAspectRatio: false,
				plugins: {
					legend: {
						position: 'top',
						labels: {
							boxWidth: 10,
							color: '#868685',
							font: { size: 11 }
						}
					},
					tooltip: {
						callbacks: {
							label: (ctx: any) => `${ctx.dataset.label}: ${formatINR(ctx.parsed.y)}`
						}
					}
				},
				scales: {
					x: {
						stacked: true,
						grid: { display: false },
						ticks: {
							color: '#868685',
							font: { size: 11 },
							maxTicksLimit: 12
						}
					},
					y: {
						stacked: true,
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
