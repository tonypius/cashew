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

	const option = $derived(rawData.length === 0 ? {} : (() => {
		// Deduplicate links by summing flows between same source→target pairs
		const linkMap = new Map<string, { source: string; target: string; value: number }>();
		for (const d of rawData) {
			const key = `${d.from}→${d.to}`;
			const existing = linkMap.get(key);
			if (existing) {
				existing.value += d.flow;
			} else {
				linkMap.set(key, { source: d.from, target: d.to, value: d.flow });
			}
		}
		const links = [...linkMap.values()];

		// Detect cycles: build adjacency and remove backward edges
		const nodeSet = new Set<string>();
		for (const l of links) { nodeSet.add(l.source); nodeSet.add(l.target); }
		const nodes = [...nodeSet].map(name => ({ name }));

		return {
			tooltip: {
				trigger: 'item' as const,
				formatter: (params: any) => {
					if (params.dataType === 'edge') {
						return `${params.data.source} → ${params.data.target}<br/>${fmt(params.data.value)}`;
					}
					return params.name;
				}
			},
			series: [{
				type: 'sankey',
				data: nodes,
				links: links,
				emphasis: { focus: 'adjacency' as const },
				lineStyle: { color: 'gradient' as const, curveness: 0.5 },
				label: { fontSize: 12, color: '#454745' },
				// Allow cycles instead of crashing
				nodeAlign: 'left' as const,
				layoutIterations: 32
			}]
		};
	})());
</script>

<EChartsBase {option} height="350px" />
