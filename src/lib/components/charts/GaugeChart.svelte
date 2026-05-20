<script lang="ts">
	import * as echarts from 'echarts/core';
	import { GaugeChart as ECGauge } from 'echarts/charts';
	import { CanvasRenderer } from 'echarts/renderers';

	echarts.use([ECGauge, CanvasRenderer]);

	interface Props {
		value: number;
		max?: number;
		label?: string;
		colorRanges?: { lte: number; color: string }[];
	}

	let { value, max = 100, label = '', colorRanges }: Props = $props();

	let container: HTMLDivElement | undefined = $state();
	let chart: echarts.ECharts | null = null;

	const defaultColorRanges = [
		{ lte: 30, color: 'var(--color-danger)' },
		{ lte: 60, color: 'var(--color-warning)' },
		{ lte: 100, color: 'var(--color-positive)' }
	];

	const ranges = $derived(colorRanges ?? defaultColorRanges);

	const option = $derived({
		series: [
			{
				type: 'gauge',
				startAngle: 180,
				endAngle: 0,
				min: 0,
				max,
				progress: {
					show: true,
					width: 10
				},
				axisLine: {
					lineStyle: {
						width: 10,
						color: ranges
					}
				},
				axisTick: { show: false },
				splitLine: { show: false },
				axisLabel: { show: false },
				pointer: { show: false },
				title: {
					show: !!label,
					offsetCenter: [0, '30%'],
					fontSize: 13,
					color: 'var(--color-text-muted)'
				},
				detail: {
					valueAnimation: true,
					offsetCenter: [0, '-5%'],
					fontSize: 22,
					fontWeight: 'bold',
					color: 'var(--color-text)',
					formatter: `{value}${label}`
				},
				data: [{ value, name: '' }]
			}
		]
	});

	$effect(() => {
		if (!container) return;

		if (!chart) {
			chart = echarts.init(container);
		}
		chart.setOption(option);

		return () => {
			if (chart) {
				chart.dispose();
				chart = null;
			}
		};
	});

	$effect(() => {
		if (!chart) return;
		chart.setOption(option);
	});
</script>

<div bind:this={container} style="width: 100%; height: 140px;"></div>
