<script lang="ts">
	import EChartsBase from './EChartsBase.svelte';
	import * as echarts from 'echarts/core';
	import { SankeyChart } from 'echarts/charts';
	import { TooltipComponent } from 'echarts/components';
	import { CanvasRenderer } from 'echarts/renderers';
	echarts.use([SankeyChart, TooltipComponent, CanvasRenderer]);

	interface Props {
		data: { from: string; to: string; flow: number }[];
	}
	let { data }: Props = $props();
	let rawData = $derived(JSON.parse(JSON.stringify(data)) as Props['data']);

	function fmt(paisa: number): string {
		return '₹' + (Math.abs(paisa) / 100).toLocaleString('en-IN', { maximumFractionDigits: 0 });
	}

	const option = $derived(rawData.length === 0 ? {} : {
		tooltip: { trigger: 'item' as const },
		series: [{
			type: 'sankey',
			data: [...new Set(rawData.flatMap(d => [d.from, d.to]))].map(name => ({ name })),
			links: rawData.map(d => ({ source: d.from, target: d.to, value: d.flow })),
			emphasis: { focus: 'adjacency' as const },
			lineStyle: { color: 'gradient' as const, curveness: 0.5 },
			label: { fontSize: 12, color: '#454745' }
		}]
	});
</script>

<EChartsBase {option} height="350px" />
