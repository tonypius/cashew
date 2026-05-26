<script lang="ts">
	import EChartsBase from './EChartsBase.svelte';
	import * as echarts from 'echarts/core';
	import { LineChart } from 'echarts/charts';
	import { TooltipComponent, GridComponent, LegendComponent } from 'echarts/components';
	import { CanvasRenderer } from 'echarts/renderers';
	echarts.use([LineChart, TooltipComponent, GridComponent, LegendComponent, CanvasRenderer]);

	interface Props {
		data: { category: string; month: string; amount: number; movingAvg: number | null }[];
	}
	let { data }: Props = $props();
	let rawData = $derived(JSON.parse(JSON.stringify(data)) as Props['data']);

	const COLORS = ['#9fe870', '#fbbf24', '#818cf8', '#f87171', '#38bdf8', '#a78bfa', '#fb923c', '#4ade80'];

	function fmt(paisa: number): string {
		return '₹' + (Math.abs(paisa) / 100).toLocaleString('en-IN', { maximumFractionDigits: 0 });
	}

	const option = $derived(rawData.length === 0 ? {} : (() => {
		const categories = [...new Set(rawData.map(d => d.category))];
		const months = [...new Set(rawData.map(d => d.month))].sort();
		return {
			tooltip: { trigger: 'axis' as const },
			legend: { top: 0, textStyle: { fontSize: 11, color: '#868685' } },
			grid: { left: 50, right: 16, top: 30, bottom: 30 },
			xAxis: { type: 'category' as const, data: months, axisLabel: { fontSize: 11, color: '#868685' } },
			yAxis: { type: 'value' as const, axisLabel: { fontSize: 11, color: '#868685' } },
			series: categories.map((cat, i) => ({
				name: cat.split(':').pop() || cat,
				type: 'line',
				data: months.map(m => {
					const entry = rawData.find(d => d.category === cat && d.month === m);
					return entry?.movingAvg ?? null;
				}),
				smooth: true,
				symbol: 'none',
				lineStyle: { color: COLORS[i % COLORS.length], type: 'dashed' as const },
				itemStyle: { color: COLORS[i % COLORS.length] }
			}))
		};
	})());
</script>

<EChartsBase {option} />
