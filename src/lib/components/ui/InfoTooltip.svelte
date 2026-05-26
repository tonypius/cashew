<script lang="ts">
	interface Props {
		text: string;
	}
	let { text }: Props = $props();
</script>

<span class="info-tip">
	<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/></svg>
	<span class="info-tip-text">{text}</span>
</span>

<style>
	.info-tip {
		position: relative;
		display: inline-flex;
		align-items: center;
		color: var(--color-text-muted, #868685);
		cursor: help;
	}
	.info-tip-text {
		display: none;
		position: absolute;
		bottom: calc(100% + 6px);
		right: 0;
		width: max-content;
		max-width: 280px;
		padding: 6px 10px;
		border-radius: 8px;
		font-size: 12px;
		line-height: 1.5;
		font-weight: 400;
		background: var(--color-bg, #1e1f1c);
		color: var(--color-text, #e8e8e6);
		border: 1px solid var(--color-border, rgba(14,15,12,0.12));
		box-shadow: 0 4px 12px rgba(0,0,0,0.15);
		z-index: 100;
		pointer-events: none;
	}
	.info-tip:hover .info-tip-text {
		display: block;
	}
</style>
