<script lang="ts">
	import EChartsBase from './EChartsBase.svelte';
	import * as echarts from 'echarts/core';
	import { BarChart } from 'echarts/charts';
	import { TooltipComponent, GridComponent } from 'echarts/components';
	import { CanvasRenderer } from 'echarts/renderers';
	echarts.use([BarChart, TooltipComponent, GridComponent, CanvasRenderer]);

	interface Props {
		data: { label: string; value: number; type: 'income' | 'expense' | 'net' }[];
	}
	let { data }: Props = $props();
	let rawData = $derived(JSON.parse(JSON.stringify(data)) as Props['data']);

	function fmt(paisa: number): string {
		return '₹' + (Math.abs(paisa) / 100).toLocaleString('en-IN', { maximumFractionDigits: 0 });
	}

	const option = $derived(rawData.length === 0 ? {} : (() => {
		const labels = rawData.map(d => d.label);
		let running = 0;
		const bases: number[] = [];
		const heights: number[] = [];
		const colors: string[] = [];
		for (const d of rawData) {
			if (d.type === 'income') {
				bases.push(0);
				heights.push(d.value);
				colors.push('#4ade80');
				running = d.value;
			} else if (d.type === 'expense') {
				bases.push(running + d.value);
				heights.push(-d.value);
				colors.push('#f87171');
				running += d.value;
			} else {
				bases.push(0);
				heights.push(d.value);
				colors.push('#38bdf8');
			}
		}
		return {
			tooltip: { trigger: 'axis' as const, formatter: (params: any) => `${params[1].axisValue}<br/>${fmt(params[1].value)}` },
			grid: { left: 60, right: 16, top: 10, bottom: 30 },
			xAxis: { type: 'category' as const, data: labels, axisLabel: { fontSize: 11, color: '#868685' } },
			yAxis: { type: 'value' as const, axisLabel: { fontSize: 11, color: '#868685' } },
			series: [
				{ type: 'bar', stack: 'waterfall', data: bases, itemStyle: { color: 'transparent' }, barWidth: '40%' },
				{ type: 'bar', stack: 'waterfall', data: heights, itemStyle: { color: (p: any) => colors[p.dataIndex] }, barWidth: '40%' }
			]
		};
	})());
</script>

<EChartsBase {option} />
