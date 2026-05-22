<script lang="ts">
	import { Chart } from 'chart.js/auto';

	interface ForecastPoint {
		month: string;
		actual?: number | null;
		forecast?: number | null;
		upper?: number | null;
		lower?: number | null;
	}

	interface Props {
		data: ForecastPoint[];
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

	let canvas: HTMLCanvasElement | undefined = $state();
	let chart: Chart | null = null;

	$effect(() => {
		if (!canvas || !data || rawData.length === 0) return;

		const labels = rawData.map((d) => formatLabel(d.month));

		// Actual line: values where actual is present, null elsewhere
		const actualData = rawData.map((d) => d.actual ?? null);

		// Find last actual index for bridging
		const lastActualIdx = rawData.reduce((acc: number, d, i) => (d.actual != null ? i : acc), -1);
		const lastActualValue = lastActualIdx >= 0 ? rawData[lastActualIdx].actual : null;

		// Projected line: null until last actual, then bridge + forecast values
		const projectedData = rawData.map((d, i) => {
			if (i < lastActualIdx) return null;
			if (i === lastActualIdx) return lastActualValue;
			return d.forecast ?? null;
		});

		const upperData = rawData.map((d, i) => {
			if (i < lastActualIdx) return null;
			if (i === lastActualIdx) return lastActualValue;
			return d.upper ?? null;
		});

		const lowerData = rawData.map((d, i) => {
			if (i < lastActualIdx) return null;
			if (i === lastActualIdx) return lastActualValue;
			return d.lower ?? null;
		});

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
