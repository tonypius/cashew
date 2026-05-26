<script lang="ts">
	import EChartsBase from './EChartsBase.svelte';
	import * as echarts from 'echarts/core';
	import { BarChart } from 'echarts/charts';
	import { TooltipComponent, GridComponent, LegendComponent } from 'echarts/components';
	import { CanvasRenderer } from 'echarts/renderers';
	echarts.use([BarChart, TooltipComponent, GridComponent, LegendComponent, CanvasRenderer]);

	interface Props {
		data: { month: string; income: number; expenses: number }[];
	}
	let { data }: Props = $props();
	let rawData = $derived(JSON.parse(JSON.stringify(data)) as Props['data']);

	function fmt(paisa: number): string {
		const abs = Math.abs(paisa);
		if (abs >= 10000000) return (paisa < 0 ? '-' : '') + '₹' + (abs / 10000000).toFixed(1) + 'L';
		return '₹' + (abs / 100).toLocaleString('en-IN', { maximumFractionDigits: 0 });
	}

	const option = $derived(rawData.length === 0 ? {} : {
		tooltip: { trigger: 'axis' as const },
		legend: { top: 0, textStyle: { fontSize: 12, color: '#868685' } },
		grid: { left: 50, right: 16, top: 30, bottom: 30 },
		xAxis: { type: 'category' as const, data: rawData.map(d => d.month), axisLabel: { fontSize: 11, color: '#868685' } },
		yAxis: { type: 'value' as const, axisLabel: { fontSize: 11, color: '#868685', formatter: (v: number) => fmt(v) } },
		series: [
			{ name: 'Income', type: 'bar', data: rawData.map(d => d.income), itemStyle: { color: '#4ade80' } },
			{ name: 'Expenses', type: 'bar', data: rawData.map(d => d.expenses), itemStyle: { color: '#f87171' } }
		]
	});
</script>

<EChartsBase {option} />
