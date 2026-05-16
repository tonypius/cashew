<script lang="ts">
	interface Props {
		ondrop: (file: File) => void;
	}

	let { ondrop }: Props = $props();
	let dragging = $state(false);

	function handleDrop(e: DragEvent) {
		e.preventDefault();
		dragging = false;
		const file = e.dataTransfer?.files[0];
		if (file) ondrop(file);
	}

	function handleChange(e: Event) {
		const target = e.target as HTMLInputElement;
		const file = target.files?.[0];
		if (file) ondrop(file);
	}

	function openFilePicker() {
		const input = document.createElement('input');
		input.type = 'file';
		input.accept = '.csv,.pdf';
		input.onchange = (e) => handleChange(e!);
		input.click();
	}
</script>

<!-- svelte-ignore a11y_click_events_have_key_events a11y_no_static_element_interactions -->
<div
	class="border-2 border-dashed rounded-[30px] p-12 text-center transition-colors cursor-pointer"
	class:border-[#9fe870]={dragging}
	class:bg-[#fafff5]={dragging}
	class:border-[rgba(14,15,12,0.12)]={!dragging}
	role="button"
	tabindex="0"
	aria-label="Upload file"
	ondragover="{(e) => { e.preventDefault(); dragging = true; }}"
	ondragleave="{() => { dragging = false; }}"
	ondrop={handleDrop}
	onclick={openFilePicker}
	onkeydown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openFilePicker(); } }}
>
	<p class="text-lg font-semibold text-[#454745]">Drop your file here</p>
	<p class="text-sm text-[#868685] mt-2">or click to browse</p>
</div>
