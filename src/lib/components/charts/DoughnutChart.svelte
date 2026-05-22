<script lang="ts">
	import ChartWrapper from './ChartWrapper.svelte';

	interface Props {
		data: { account: string; amount: number }[];
	}

	let { data }: Props = $props();
	let rawData = $derived(JSON.parse(JSON.stringify(data)) as Props['data']);

	const colors = ['#9fe870', '#054d28', '#d03238', '#ffd11a', '#ffc091', '#454745', '#868685', '#e8ebe6'];

	function formatINR(value: number): string {
		return '₹' + (value / 100).toLocaleString('en-IN', { minimumFractionDigits: 2 });
	}

	function shortenAccount(name: string): string {
		const parts = name.split(':');
		return parts[parts.length - 1];
	}

	let chartData = $derived({
		labels: rawData.map((d) => shortenAccount(d.account)),
		datasets: [{
			data: rawData.map((d) => d.amount),
			backgroundColor: rawData.map((_, i) => colors[i % colors.length]),
			borderWidth: 0,
			hoverOffset: 6
		}]
	});

	let chartOptions = {
		responsive: true,
		maintainAspectRatio: false,
		cutout: '65%',
		plugins: {
			legend: {
				position: 'bottom' as const,
				labels: {
					color: '#454745',
					font: { size: 11 },
					boxWidth: 12,
					padding: 12,
					generateLabels: (chart: any) => {
						const dataset = chart.data.datasets[0];
						return chart.data.labels.map((label: string, i: number) => ({
							text: `${label}: ${formatINR(dataset.data[i])}`,
							fillStyle: dataset.backgroundColor[i],
							hidden: false,
							index: i
						}));
					}
				}
			},
			tooltip: {
				callbacks: {
					label: (ctx: any) => `${ctx.label}: ${formatINR(ctx.parsed)}`
				}
			}
		}
	};
</script>

<div class="h-64">
	<ChartWrapper type="doughnut" data={chartData} options={chartOptions} />
</div>
