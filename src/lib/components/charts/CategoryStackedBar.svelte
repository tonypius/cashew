<script lang="ts">
	import EChartsBase from './EChartsBase.svelte';
	import * as echarts from 'echarts/core';
	import { BarChart } from 'echarts/charts';
	import { TooltipComponent, GridComponent, LegendComponent } from 'echarts/components';
	import { CanvasRenderer } from 'echarts/renderers';
	echarts.use([BarChart, TooltipComponent, GridComponent, LegendComponent, CanvasRenderer]);

	interface Props {
		data: { month: string; categories: Record<string, number> }[];
	}
	let { data }: Props = $props();
	let rawData = $derived(JSON.parse(JSON.stringify(data)) as Props['data']);

	const COLORS = ['#9fe870', '#fbbf24', '#818cf8', '#f87171', '#38bdf8', '#a78bfa', '#fb923c', '#4ade80'];

	function fmt(paisa: number): string {
		return '₹' + (Math.abs(paisa) / 100).toLocaleString('en-IN', { maximumFractionDigits: 0 });
	}

	const option = $derived(rawData.length === 0 ? {} : (() => {
		const months = rawData.map(d => d.month);
		const allCats = [...new Set(rawData.flatMap(d => Object.keys(d.categories)))];
		return {
			tooltip: { trigger: 'axis' as const },
			legend: { top: 0, textStyle: { fontSize: 11, color: '#868685' } },
			grid: { left: 50, right: 16, top: 30, bottom: 30 },
			xAxis: { type: 'category' as const, data: months, axisLabel: { fontSize: 11, color: '#868685' } },
			yAxis: { type: 'value' as const, axisLabel: { fontSize: 11, color: '#868685' } },
			series: allCats.map((cat, i) => ({
				name: cat,
				type: 'bar',
				stack: 'total',
				data: rawData.map(d => d.categories[cat] ?? 0),
				itemStyle: { color: COLORS[i % COLORS.length] }
			}))
		};
	})());
</script>

<EChartsBase {option} />
