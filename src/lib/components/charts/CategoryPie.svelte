<script lang="ts">
	import EChartsBase from './EChartsBase.svelte';
	import * as echarts from 'echarts/core';
	import { PieChart } from 'echarts/charts';
	import { TooltipComponent, LegendComponent } from 'echarts/components';
	import { CanvasRenderer } from 'echarts/renderers';
	echarts.use([PieChart, TooltipComponent, LegendComponent, CanvasRenderer]);

	interface Props {
		data: { account: string; amount: number }[];
	}
	let { data }: Props = $props();
	let rawData = $derived(JSON.parse(JSON.stringify(data)) as Props['data']);

	const COLORS = ['#9fe870', '#fbbf24', '#818cf8', '#f87171', '#38bdf8', '#a78bfa', '#fb923c', '#4ade80'];

	function fmt(paisa: number): string {
		return '₹' + (Math.abs(paisa) / 100).toLocaleString('en-IN', { maximumFractionDigits: 0 });
	}

	const option = $derived(rawData.length === 0 ? {} : {
		tooltip: { formatter: (p: any) => `${p.name}: ${fmt(p.value)}` },
		legend: { orient: 'vertical' as const, right: 0, top: 'center', textStyle: { fontSize: 11, color: '#868685' } },
		series: [{
			type: 'pie',
			radius: ['40%', '70%'],
			center: ['35%', '50%'],
			data: rawData.map((d, i) => ({
				name: d.account.replace('Expenses:', ''),
				value: d.amount,
				itemStyle: { color: COLORS[i % COLORS.length] }
			})),
			label: { show: false }
		}]
	});
</script>

<EChartsBase {option} />
