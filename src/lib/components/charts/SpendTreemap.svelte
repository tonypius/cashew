<script lang="ts">
	import EChartsBase from './EChartsBase.svelte';
	import * as echarts from 'echarts/core';
	import { TreemapChart } from 'echarts/charts';
	import { TooltipComponent } from 'echarts/components';
	import { CanvasRenderer } from 'echarts/renderers';
	echarts.use([TreemapChart, TooltipComponent, CanvasRenderer]);

	interface Props {
		data: { category: string; parent: string; amount: number }[];
	}
	let { data }: Props = $props();
	let rawData = $derived(JSON.parse(JSON.stringify(data)) as Props['data']);

	const COLORS = ['#9fe870', '#fbbf24', '#818cf8', '#f87171', '#38bdf8', '#a78bfa', '#fb923c', '#4ade80'];

	function fmt(paisa: number): string {
		return '₹' + (Math.abs(paisa) / 100).toLocaleString('en-IN', { maximumFractionDigits: 2 });
	}

	const option = $derived(rawData.length === 0 ? {} : {
		tooltip: { formatter: (p: any) => `${p.name}: ${fmt(p.value)}` },
		series: [{
			type: 'treemap',
			data: rawData.map((d, i) => ({
				name: d.category,
				value: d.amount,
				itemStyle: { color: COLORS[i % COLORS.length] }
			})),
			label: { show: true, fontSize: 12, formatter: (p: any) => `${p.name}\n${fmt(p.value)}` },
			breadcrumb: { show: false },
			leafDepth: 1
		}]
	});
</script>

<EChartsBase {option} height="250px" />
