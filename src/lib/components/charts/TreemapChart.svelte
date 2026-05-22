<script lang="ts">
	import { Chart } from 'chart.js/auto';
	import { TreemapController, TreemapElement } from 'chartjs-chart-treemap';
	Chart.register(TreemapController, TreemapElement);

	interface Props {
		data: { category: string; parent: string; amount: number }[];
	}

	let { data }: Props = $props();
	let rawData = $derived(JSON.parse(JSON.stringify(data)) as Props['data']);
	let canvas: HTMLCanvasElement | undefined = $state();
	let chart: Chart | null = null;

	const COLORS = ['#9fe870', '#fbbf24', '#818cf8', '#f87171', '#38bdf8', '#a78bfa', '#fb923c', '#4ade80'];

	function formatINR(paisa: number): string {
		return '₹' + (Math.abs(paisa) / 100).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
	}

	function getBgColor() {
		const style = getComputedStyle(document.documentElement);
		return style.getPropertyValue('--color-bg-card').trim() || '#1a1a1a';
	}

	$effect(() => {
		if (!canvas) return;
		if (rawData.length === 0) return;

		// Destroy and recreate on data change
		if (chart) {
			chart.destroy();
			chart = null;
		}

		chart = new Chart(canvas, {
			type: 'treemap' as any,
			data: {
				datasets: [{
					tree: rawData,
					key: 'amount',
					groups: ['category'],
					backgroundColor: (ctx: any) => COLORS[ctx.dataIndex % COLORS.length],
					borderColor: getBgColor(),
					borderWidth: 2,
					labels: {
						display: true,
						formatter: (ctx: any) => {
							const dataItem = ctx.dataset.data[ctx.dataIndex];
							if (!dataItem) return '';
							const label = dataItem.g || dataItem._data?.category || '';
							const value = formatINR(dataItem.v);
							return [label, value];
						}
					} as any,
					captions: {
						display: false
					} as any
				} as any]
			},
			options: {
				responsive: true,
				maintainAspectRatio: false,
				plugins: {
					legend: { display: false },
					tooltip: {
						callbacks: {
							title: () => '',
							label: (ctx: any) => {
								const dataItem = ctx.dataset.data[ctx.dataIndex];
								if (!dataItem) return '';
								const label = dataItem.g || dataItem._data?.category || '';
								return `${label}: ${formatINR(dataItem.v)}`;
							}
						}
					}
				}
			}
		} as any);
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
