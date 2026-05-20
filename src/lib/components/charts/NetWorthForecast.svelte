<script lang="ts">
	import { Chart } from 'chart.js/auto';

	interface Props {
		actual: { date: string; actual: number }[];
		forecast: { date: string; projected: number; upper: number; lower: number }[];
	}
	let { actual, forecast }: Props = $props();

	const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

	function formatLabel(dateStr: string): string {
		const [year, month] = dateStr.split('-');
		return `${monthNames[parseInt(month) - 1]} ${year}`;
	}

	function formatINR(value: number): string {
		return '₹' + (value / 100).toLocaleString('en-IN', { maximumFractionDigits: 0 });
	}

	let canvas: HTMLCanvasElement | undefined = $state();
	let chart: Chart | null = null;

	$effect(() => {
		if (!canvas) return;

		// Build combined labels
		const allDates: string[] = [
			...actual.map((a) => a.date),
			...forecast.map((f) => f.date)
		];
		const labels = allDates.map(formatLabel);

		const actualCount = actual.length;

		// Actual data: values for actual period, null for forecast period
		const actualData = [
			...actual.map((a) => a.actual),
			...forecast.map(() => null)
		];

		// Bridge pattern: null for actual (except last point) + forecast values
		const bridgePrefix = actual.slice(0, -1).map(() => null);
		const lastActual = actual.length > 0 ? actual[actual.length - 1].actual : null;

		const projectedData = [...bridgePrefix, lastActual, ...forecast.map((f) => f.projected)];
		const upperData = [...bridgePrefix, lastActual, ...forecast.map((f) => f.upper)];
		const lowerData = [...bridgePrefix, lastActual, ...forecast.map((f) => f.lower)];

		const chartData = {
			labels,
			datasets: [
				{
					label: 'Actual',
					data: actualData,
					borderColor: '#9fe870',
					borderWidth: 2,
					pointRadius: 3,
					pointBackgroundColor: '#9fe870',
					fill: false,
					tension: 0.3
				},
				{
					label: 'Projected',
					data: projectedData,
					borderColor: '#9fe870',
					borderWidth: 2,
					borderDash: [6, 4],
					pointRadius: 0,
					fill: false,
					tension: 0.3
				},
				{
					label: 'Upper',
					data: upperData,
					borderColor: 'transparent',
					pointRadius: 0,
					fill: '+1',
					backgroundColor: 'rgba(159, 232, 112, 0.08)',
					tension: 0.3
				},
				{
					label: 'Lower',
					data: lowerData,
					borderColor: 'transparent',
					pointRadius: 0,
					fill: false,
					tension: 0.3
				}
			]
		};

		const chartOptions = {
			responsive: true,
			maintainAspectRatio: false,
			plugins: {
				legend: { display: false },
				tooltip: {
					callbacks: {
						label: (ctx: any) => {
							if (ctx.parsed.y === null) return '';
							return `${ctx.dataset.label}: ${formatINR(ctx.parsed.y)}`;
						}
					}
				}
			},
			scales: {
				x: {
					grid: { display: false },
					ticks: {
						color: '#868685',
						font: { size: 11 },
						maxTicksLimit: 8
					}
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

		if (chart) {
			chart.data = chartData;
			chart.options = chartOptions;
			chart.update();
		} else {
			chart = new Chart(canvas, { type: 'line', data: chartData, options: chartOptions });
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

<div style="height: 250px;">
	<canvas bind:this={canvas}></canvas>
</div>
