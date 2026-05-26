<script lang="ts">
	import EChartsBase from './EChartsBase.svelte';
	import * as echarts from 'echarts/core';
	import { LineChart } from 'echarts/charts';
	import { TooltipComponent, GridComponent } from 'echarts/components';
	import { CanvasRenderer } from 'echarts/renderers';
	echarts.use([LineChart, TooltipComponent, GridComponent, CanvasRenderer]);

	interface Props {
		data: { date: string; value: number }[];
	}
	let { data }: Props = $props();
	let rawData = $derived(JSON.parse(JSON.stringify(data)) as Props['data']);

	function fmt(paisa: number): string {
		const abs = Math.abs(paisa);
		if (abs >= 1000000000) return (paisa < 0 ? '-' : '') + '₹' + (abs / 1000000000).toFixed(1) + 'Cr';
		if (abs >= 10000000) return (paisa < 0 ? '-' : '') + '₹' + (abs / 10000000).toFixed(1) + 'L';
		if (abs >= 100000) return (paisa < 0 ? '-' : '') + '₹' + (abs / 100000).toFixed(1) + 'K';
		return '₹' + (abs / 100).toLocaleString('en-IN', { maximumFractionDigits: 0 });
	}

	const option = $derived(rawData.length === 0 ? {} : {
		tooltip: {
			trigger: 'axis' as const,
			formatter: (params: any) => `${params[0].axisValue}<br/>${fmt(params[0].value)}`
		},
		grid: { left: 50, right: 16, top: 10, bottom: 30 },
		xAxis: { type: 'category' as const, data: rawData.map(d => d.date), axisLabel: { fontSize: 11, color: '#868685' } },
		yAxis: { type: 'value' as const, axisLabel: { fontSize: 11, color: '#868685', formatter: (v: number) => fmt(v) } },
		series: [{
			type: 'line',
			data: rawData.map(d => d.value),
			smooth: true,
			symbol: 'none',
			lineStyle: { color: '#9fe870', width: 2 },
			areaStyle: { color: { type: 'linear' as const, x: 0, y: 0, x2: 0, y2: 1, colorStops: [{ offset: 0, color: 'rgba(159,232,112,0.25)' }, { offset: 1, color: 'rgba(159,232,112,0.02)' }] } }
		}]
	});
</script>

<EChartsBase {option} />
