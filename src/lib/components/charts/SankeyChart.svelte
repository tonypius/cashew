<script lang="ts">
	import { Chart } from 'chart.js/auto';
	import { SankeyController, Flow } from 'chartjs-chart-sankey';
	Chart.register(SankeyController, Flow);

	interface Props {
		data: { from: string; to: string; flow: number }[];
	}

	let { data }: Props = $props();
	let rawData = $derived(JSON.parse(JSON.stringify(data)) as Props['data']);
	let canvas: HTMLCanvasElement | undefined = $state();
	let chart: Chart | null = null;

	function formatINR(paisa: number): string {
		return '₹' + (Math.abs(paisa) / 100).toLocaleString('en-IN', { maximumFractionDigits: 0 });
	}

	const incomeColor = '#4ade80';
	const totalIncomeColor = '#9fe870';
	const savingsColor = '#34d399';
	const expenseColors = ['#f87171', '#fb923c', '#fbbf24', '#a78bfa', '#f472b6', '#60a5fa', '#c084fc', '#38bdf8'];

	function getNodeColor(key: string): string {
		const lower = key.toLowerCase();
		if (lower.includes('savings') || lower.includes('invest')) return savingsColor;
		if (lower.includes('total income') || lower.includes('total_in')) return totalIncomeColor;
		if (lower.includes('salary') || lower.includes('freelance') || lower.includes('income') || lower.includes('interest') || lower.includes('dividend')) return incomeColor;

		// Expense categories get assigned from the expense palette
		let hash = 0;
		for (let i = 0; i < key.length; i++) {
			hash = key.charCodeAt(i) + ((hash << 5) - hash);
		}
		return expenseColors[Math.abs(hash) % expenseColors.length];
	}

	function createChart() {
		if (!canvas || rawData.length === 0) return;

		if (chart) {
			chart.destroy();
			chart = null;
		}

		chart = new Chart(canvas, {
			type: 'sankey' as any,
			data: {
				datasets: [{
					label: 'Cash Flow',
					data: rawData,
					colorFrom: (c: any) => getNodeColor(c.dataset.data[c.dataIndex].from),
					colorTo: (c: any) => getNodeColor(c.dataset.data[c.dataIndex].to),
					colorMode: 'gradient',
					alpha: 0.9,
					size: 'max',
					labels: Object.fromEntries(
						[...new Set(rawData.flatMap((d: any) => [d.from, d.to]))].map((k: any) => [k, k])
					)
				}]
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
								const item = ctx.dataset.data[ctx.dataIndex];
								return `${item.from} → ${item.to}: ${formatINR(item.flow)}`;
							}
						}
					}
				}
			}
		} as any);
	}

	$effect(() => {
		// Track data to trigger re-creation
		const _data = rawData;
		void _data;
		if (canvas) {
			createChart();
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

<div style="height: 300px; position: relative;">
	<canvas bind:this={canvas}></canvas>
</div>
