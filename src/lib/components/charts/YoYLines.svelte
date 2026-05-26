<script lang="ts">
	import EChartsBase from './EChartsBase.svelte';
	import * as echarts from 'echarts/core';
	import { LineChart } from 'echarts/charts';
	import { TooltipComponent, GridComponent, LegendComponent } from 'echarts/components';
	import { CanvasRenderer } from 'echarts/renderers';
	echarts.use([LineChart, TooltipComponent, GridComponent, LegendComponent, CanvasRenderer]);

	interface Props {
		data: { year: number; month: number; income: number; expenses: number }[];
	}
	let { data }: Props = $props();
	let rawData = $derived(JSON.parse(JSON.stringify(data)) as Props['data']);

	const COLORS = ['#9fe870', '#f87171', '#38bdf8', '#a78bfa', '#fbbf24'];
	const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

	function fmt(paisa: number): string {
		return '₹' + (Math.abs(paisa) / 100).toLocaleString('en-IN', { maximumFractionDigits: 0 });
	}

	const option = $derived(rawData.length === 0 ? {} : (() => {
		const years = [...new Set(rawData.map(d => d.year))].sort();
		return {
			tooltip: { trigger: 'axis' as const },
			legend: { top: 0, textStyle: { fontSize: 12, color: '#868685' } },
			grid: { left: 50, right: 16, top: 30, bottom: 30 },
			xAxis: { type: 'category' as const, data: months, axisLabel: { fontSize: 11, color: '#868685' } },
			yAxis: { type: 'value' as const, axisLabel: { fontSize: 11, color: '#868685' } },
			series: years.map((year, i) => ({
				name: String(year),
				type: 'line',
				data: months.map((_, mi) => {
					const match = rawData.find(d => d.year === year && d.month === mi + 1);
					return match ? match.expenses : null;
				}),
				smooth: true,
				symbol: 'circle',
				symbolSize: 4,
				lineStyle: { color: COLORS[i % COLORS.length] },
				itemStyle: { color: COLORS[i % COLORS.length] }
			}))
		};
	})());
</script>

<EChartsBase {option} />
