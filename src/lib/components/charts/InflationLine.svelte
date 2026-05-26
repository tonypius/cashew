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
		const abs = Math.abs(paisa);
		if (abs >= 10000000) return '₹' + (abs / 10000000).toFixed(1) + 'L';
		if (abs >= 100000) return '₹' + (abs / 100000).toFixed(1) + 'K';
		return '₹' + (abs / 100).toLocaleString('en-IN', { maximumFractionDigits: 0 });
	}

	const option = $derived(rawData.length === 0 ? {} : (() => {
		const categories = [...new Set(rawData.map(d => d.category))];
		const months = [...new Set(rawData.map(d => d.month))].sort();
		// Only show top 6 categories by total amount
		const catTotals = categories.map(c => ({
			cat: c,
			total: rawData.filter(d => d.category === c).reduce((s, d) => s + d.amount, 0)
		})).sort((a, b) => b.total - a.total).slice(0, 6);
		const topCats = catTotals.map(c => c.cat);
		return {
			tooltip: {
				trigger: 'axis' as const,
				confine: true,
				formatter: (params: any[]) => {
					if (!Array.isArray(params)) return '';
					let html = `<div style="font-weight:600;margin-bottom:4px">${params[0].axisValue}</div>`;
					for (const p of params) {
						if (p.value != null) {
							html += `<div style="display:flex;align-items:center;gap:4px"><span style="display:inline-block;width:10px;height:3px;background:${p.color};border-radius:2px"></span>${p.seriesName}: <b>${fmt(p.value)}</b></div>`;
						}
					}
					return html;
				}
			},
			legend: {
				type: 'scroll' as const,
				top: 0,
				textStyle: { fontSize: 11, color: '#868685' },
				pageTextStyle: { fontSize: 11, color: '#868685' },
				pageIconColor: '#868685',
				pageIconInactiveColor: '#ccc'
			},
			grid: { left: 55, right: 20, top: 45, bottom: 35 },
			xAxis: {
				type: 'category' as const,
				data: months,
				axisLabel: { fontSize: 11, color: '#868685', rotate: months.length > 12 ? 30 : 0 }
			},
			yAxis: {
				type: 'value' as const,
				axisLabel: { fontSize: 11, color: '#868685', formatter: (v: number) => fmt(v) }
			},
			series: topCats.map((cat, i) => ({
				name: cat.split(':').pop() || cat.split(':').slice(-2).join('/'),
				type: 'line',
				data: months.map(m => {
					const entry = rawData.find(d => d.category === cat && d.month === m);
					return entry?.movingAvg ?? null;
				}),
				smooth: true,
				symbol: 'none',
				lineStyle: { color: COLORS[i % COLORS.length], type: 'dashed' as const, width: 2 },
				itemStyle: { color: COLORS[i % COLORS.length] }
			}))
		};
	})());
</script>

<EChartsBase {option} />
