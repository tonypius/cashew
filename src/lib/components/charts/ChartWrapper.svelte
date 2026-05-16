<script lang="ts">
	import { Chart } from 'chart.js/auto';

	interface Props {
		type: 'line' | 'bar' | 'doughnut';
		data: any;
		options?: any;
	}

	let { type, data, options = {} }: Props = $props();
	let canvas: HTMLCanvasElement | undefined = $state();
	let chart: Chart | null = null;

	$effect(() => {
		if (!canvas) return;
		if (chart) {
			chart.data = data;
			chart.options = options;
			chart.update();
		} else {
			chart = new Chart(canvas, { type, data, options });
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

<canvas bind:this={canvas}></canvas>
