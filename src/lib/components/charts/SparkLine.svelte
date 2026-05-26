<script lang="ts">
	import EChartsBase from './EChartsBase.svelte';
	import * as echarts from 'echarts/core';
	import { LineChart } from 'echarts/charts';
	import { GridComponent } from 'echarts/components';
	import { CanvasRenderer } from 'echarts/renderers';
	echarts.use([LineChart, GridComponent, CanvasRenderer]);

	interface Props {
		data: number[];
		color?: string;
	}
	let { data, color = '#9fe870' }: Props = $props();
	let rawData = $derived([...data]);

	const option = $derived({
		animation: false,
		grid: { left: 0, right: 0, top: 2, bottom: 2 },
		xAxis: { show: false, type: 'category' as const, data: rawData.map((_, i) => i) },
		yAxis: { show: false, type: 'value' as const },
		series: [{
			type: 'line',
			data: rawData,
			smooth: 0.3,
			symbol: 'none',
			lineStyle: { width: 1.5, color },
			areaStyle: { color: color + '33' }
		}]
	});
</script>

<EChartsBase {option} height="30px" />
