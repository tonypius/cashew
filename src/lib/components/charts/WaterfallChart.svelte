<script lang="ts">
	import { Chart } from 'chart.js/auto';

	interface Props {
		data: { label: string; value: number; type: string }[];
	}

	let { data }: Props = $props();
	let rawData = $derived(JSON.parse(JSON.stringify(data)) as Props['data']);
	let canvas: HTMLCanvasElement | undefined = $state();
	let chart: Chart | null = null;

	function formatINR(paisa: number): string {
		return '₹' + (Math.abs(paisa) / 100).toLocaleString('en-IN', { maximumFractionDigits: 0 });
	}

	let chartConfig = $derived.by(() => {
		const labels: string[] = [];
		const spacerData: (number | null)[] = [];
		const barData: (number | null)[] = [];
		const barColors: string[] = [];

		let cumulative = 0;

		for (const item of rawData) {
			labels.push(item.label);

			if (item.type === 'income' || item.type === 'net') {
				const base = Math.min(0, item.value);
				const top = Math.max(0, item.value);
				spacerData.push(base);
				barData.push(top - base);
				barColors.push(item.value >= 0 ? '#9fe870' : '#f87171');
				cumulative = item.value;
			} else {
				const base = cumulative + Math.min(0, item.value);
				const top = cumulative + Math.max(0, item.value);
				spacerData.push(base);
				barData.push(top - base);
				barColors.push(item.value >= 0 ? '#9fe870' : '#f87171');
				cumulative += item.value;
			}
		}

		return {
			labels,
			spacerData,
			barData,
			barColors
		};
	});

	$effect(() => {
		if (!canvas) return;

		const { labels, spacerData, barData, barColors } = chartConfig;

		if (chart) {
			chart.data.labels = labels;
			chart.data.datasets[0].data = spacerData;
			chart.data.datasets[1].data = barData;
			chart.data.datasets[1].backgroundColor = barColors;
			chart.update();
		} else {
			chart = new Chart(canvas, {
				type: 'bar',
				data: {
					labels,
					datasets: [
						{
							label: 'Spacer',
							data: spacerData,
							backgroundColor: 'transparent',
							borderWidth: 0,
							borderSkipped: false as any
						},
						{
							label: 'Value',
							data: barData,
							backgroundColor: barColors,
							borderWidth: 0,
							borderSkipped: false as any
						}
					]
				},
				options: {
					responsive: true,
					maintainAspectRatio: false,
					plugins: {
						legend: { display: false },
						tooltip: {
							callbacks: {
								label: (ctx: any) => {
									if (ctx.datasetIndex === 0) return '';
									const idx = ctx.dataIndex;
									const item = data[idx];
									const prefix = item.value >= 0 ? '+' : '';
									return `${prefix}${formatINR(item.value)}`;
								}
							},
							filter: (item: any) => item.datasetIndex === 1
						}
					},
					scales: {
						x: {
							stacked: true,
							grid: { display: false },
							ticks: { color: '#868685', font: { size: 11 } }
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
