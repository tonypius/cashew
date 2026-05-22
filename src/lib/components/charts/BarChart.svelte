<script lang="ts">
	import ChartWrapper from './ChartWrapper.svelte';

	interface Props {
		data: { month: string; income: number; expenses: number }[];
	}

	let { data }: Props = $props();
	let rawData = $derived(JSON.parse(JSON.stringify(data)) as Props['data']);

	const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

	function formatLabel(dateStr: string): string {
		const [year, month] = dateStr.split('-');
		return `${monthNames[parseInt(month) - 1]} ${year}`;
	}

	function formatINR(value: number): string {
		return '₹' + (value / 100).toLocaleString('en-IN', { maximumFractionDigits: 0 });
	}

	let chartData = $derived({
		labels: rawData.map((d) => formatLabel(d.month)),
		datasets: [
			{
				label: 'Income',
				data: rawData.map((d) => d.income),
				backgroundColor: '#9fe870',
				borderRadius: 6
			},
			{
				label: 'Expenses',
				data: rawData.map((d) => d.expenses),
				backgroundColor: '#d03238',
				borderRadius: 6
			}
		]
	});

	let chartOptions = {
		responsive: true,
		maintainAspectRatio: false,
		plugins: {
			legend: {
				position: 'top' as const,
				align: 'end' as const,
				labels: { color: '#454745', font: { size: 12 }, boxWidth: 12, borderRadius: 3 }
			},
			tooltip: {
				callbacks: {
					label: (ctx: any) => `${ctx.dataset.label}: ${formatINR(ctx.parsed.y)}`
				}
			}
		},
		scales: {
			x: {
				grid: { display: false },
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
	};
</script>

<div class="h-64">
	<ChartWrapper type="bar" data={chartData} options={chartOptions} />
</div>
