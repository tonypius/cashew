<script lang="ts">
	import * as echarts from 'echarts/core';
	import { HeatmapChart } from 'echarts/charts';
	import { CalendarComponent, TooltipComponent, VisualMapComponent } from 'echarts/components';
	import { CanvasRenderer } from 'echarts/renderers';
	echarts.use([HeatmapChart, CalendarComponent, TooltipComponent, VisualMapComponent, CanvasRenderer]);

	interface Props {
		data: { date: string; amount: number }[];
	}

	let { data }: Props = $props();
	let rawData = $derived(JSON.parse(JSON.stringify(data)) as Props['data']);

	let container: HTMLDivElement | undefined = $state();
	let chart: echarts.ECharts | null = null;

	function formatINR(paisa: number): string {
		return '₹' + (Math.abs(paisa) / 100).toLocaleString('en-IN', { maximumFractionDigits: 2 });
	}

	let years = $derived(() => {
		const yearSet = new Set<number>();
		for (const d of rawData) {
			yearSet.add(parseInt(d.date.substring(0, 4)));
		}
		return [...yearSet].sort();
	});

	let option = $derived(() => {
		const yearList = years();
		if (yearList.length === 0) return {};

		const seriesData = rawData.map((d) => [d.date, d.amount]);

		return {
			tooltip: {
				formatter: (params: any) => {
					const date = params.value[0];
					const amount = params.value[1];
					return `${date}<br/>${formatINR(amount)}`;
				}
			},
			visualMap: {
				min: 0,
				max: Math.max(...rawData.map((d) => d.amount), 1),
				type: 'continuous' as const,
				orient: 'horizontal' as const,
				left: 'center',
				bottom: 0,
				text: ['More', 'Less'],
				textStyle: { color: '#868685', fontSize: 11 },
				inRange: {
					color: ['#1a1b18', '#0e4429', '#006d32', '#26a641', '#39d353']
				}
			},
			calendar: yearList.map((year) => ({
				range: year,
				orient: 'horizontal' as const,
				monthLabel: {
					nameMap: 'EN',
					color: '#868685',
					fontSize: 11
				},
				dayLabel: {
					nameMap: 'EN',
					color: '#868685',
					fontSize: 10
				},
				yearLabel: { show: true, color: '#0e0f0c', fontSize: 14 },
				splitLine: {
					lineStyle: { color: 'rgba(14,15,12,0.12)' }
				},
				itemStyle: {
					borderWidth: 2,
					borderColor: '#ffffff'
				},
				top: yearList.length > 1 ? 30 + yearList.indexOf(year) * 200 : 30,
				left: 60,
				right: 40,
				bottom: yearList.indexOf(year) === yearList.length - 1 ? 50 : undefined,
				height: 120,
				cellSize: ['auto', 14]
			})),
			series: [{
				type: 'heatmap',
				coordinateSystem: 'calendar',
				data: seriesData
			}]
		};
	});

	$effect(() => {
		if (!container) return;

		if (!chart) {
			chart = echarts.init(container);
		}
		chart.setOption(option(), true);

		const onResize = () => chart?.resize();
		window.addEventListener('resize', onResize);

		return () => {
			window.removeEventListener('resize', onResize);
			if (chart) {
				chart.dispose();
				chart = null;
			}
		};
	});

	$effect(() => {
		if (chart) {
			chart.setOption(option(), true);
		}
	});
</script>

<div bind:this={container} style="width: 100%; height: {years().length > 1 ? years().length * 200 + 70 : 220}px;"></div>
