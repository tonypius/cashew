<script lang="ts">
	import EChartsBase from './EChartsBase.svelte';
	import * as echarts from 'echarts/core';
	import { LineChart } from 'echarts/charts';
	import { TooltipComponent, GridComponent } from 'echarts/components';
	import { CanvasRenderer } from 'echarts/renderers';
	echarts.use([LineChart, TooltipComponent, GridComponent, CanvasRenderer]);

	interface Props {
		data: { month: string; actual: number | null; forecast: number | null; upper: number | null; lower: number | null }[];
	}
	let { data }: Props = $props();
	let rawData = $derived(JSON.parse(JSON.stringify(data)) as Props['data']);

	function fmt(paisa: number): string {
		const abs = Math.abs(paisa);
		if (abs >= 10000000) return '₹' + (abs / 10000000).toFixed(1) + 'L';
		return '₹' + (abs / 100).toLocaleString('en-IN', { maximumFractionDigits: 0 });
	}

	const option = $derived(rawData.length === 0 ? {} : {
		tooltip: { trigger: 'axis' as const },
		grid: { left: 50, right: 16, top: 10, bottom: 30 },
		xAxis: { type: 'category' as const, data: rawData.map(d => d.month), axisLabel: { fontSize: 11, color: '#868685' } },
		yAxis: { type: 'value' as const, axisLabel: { fontSize: 11, color: '#868685' } },
		series: [
			{
				name: 'Actual',
				type: 'line',
				data: rawData.map(d => d.actual),
				smooth: true,
				symbol: 'none',
				lineStyle: { color: '#9fe870', width: 2 },
				areaStyle: { color: 'rgba(159,232,112,0.1)' }
			},
			{
				name: 'Forecast',
				type: 'line',
				data: rawData.map(d => d.forecast),
				smooth: true,
				symbol: 'none',
				lineStyle: { color: '#38bdf8', width: 2, type: 'dashed' as const }
			},
			{
				name: 'Upper',
				type: 'line',
				data: rawData.map(d => d.upper),
				symbol: 'none',
				lineStyle: { width: 0 },
				areaStyle: { color: 'rgba(56,189,248,0.1)' }
			},
			{
				name: 'Lower',
				type: 'line',
				data: rawData.map(d => d.lower),
				symbol: 'none',
				lineStyle: { width: 0 },
				areaStyle: { color: 'rgba(56,189,248,0.1)' }
			}
		]
	});
</script>

<EChartsBase {option} />
