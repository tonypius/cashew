<script lang="ts">
	import ChartWrapper from './ChartWrapper.svelte';

	interface Props {
		data: { date: string; value: number }[];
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
		labels: rawData.map((d) => formatLabel(d.date)),
		datasets: [{
			label: 'Net Worth',
			data: rawData.map((d) => d.value),
			borderColor: '#9fe870',
			backgroundColor: 'rgba(159, 232, 112, 0.2)',
			fill: true,
			tension: 0.3,
			pointRadius: 3,
			pointBackgroundColor: '#9fe870'
		}]
	});

	let chartOptions = {
		responsive: true,
		maintainAspectRatio: false,
		plugins: {
			legend: { display: false },
			tooltip: {
				callbacks: {
					label: (ctx: any) => formatINR(ctx.parsed.y)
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
	};
</script>

<div class="h-64">
	<ChartWrapper type="line" data={chartData} options={chartOptions} />
</div>
