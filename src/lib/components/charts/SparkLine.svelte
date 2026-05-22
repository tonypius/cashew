<script lang="ts">
	import { Chart } from 'chart.js/auto';

	interface Props {
		data: number[];
		color?: string;
	}

	let { data, color = '#9fe870' }: Props = $props();
	let rawData = $derived([...data]);
	let canvas: HTMLCanvasElement | undefined = $state();
	let chart: Chart | null = null;

	$effect(() => {
		if (!canvas) return;

		const config = {
			type: 'line' as const,
			data: {
				labels: rawData.map((_, i) => i),
				datasets: [{
					data: rawData,
					borderColor: color,
					borderWidth: 1.5,
					pointRadius: 0,
					tension: 0.3,
					fill: false
				}]
			},
			options: {
				responsive: true,
				maintainAspectRatio: false,
				animation: { duration: 0 },
				plugins: {
					legend: { display: false },
					tooltip: { enabled: false }
				},
				scales: {
					x: { display: false },
					y: { display: false }
				}
			}
		};

		if (chart) {
			chart.data = config.data;
			chart.update();
		} else {
			chart = new Chart(canvas, config);
		}
	});

	$effect(() => {
		return () => {
			if (chart) {
				chart.destroy();
				chart = null;
			}
		};
	})
</script>

<div class="sparkline-container">
	<canvas bind:this={canvas}></canvas>
</div>

<style>
	.sparkline-container {
		width: 100%;
		height: 30px;
	}
</style>
