<script lang="ts">
	import * as echarts from 'echarts/core';
	import { CanvasRenderer } from 'echarts/renderers';
	echarts.use([CanvasRenderer]);

	interface Props {
		option: Record<string, any>;
		height?: string;
	}
	let { option, height = '300px' }: Props = $props();
	let container: HTMLDivElement | undefined = $state();
	let chart: echarts.ECharts | null = null;

	$effect(() => {
		if (!container) return;
		if (!chart) {
			chart = echarts.init(container);
		}
		chart.setOption(option, true);
	});

	$effect(() => {
		if (!chart) return;
		const onResize = () => chart?.resize();
		window.addEventListener('resize', onResize);
		return () => {
			window.removeEventListener('resize', onResize);
			if (chart) {
				chart.dispose();
				chart = null;
			}
		};
	});
</script>

<div bind:this={container} style="width: 100%; height: {height};"></div>
