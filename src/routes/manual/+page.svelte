<script lang="ts">
	import Button from '$lib/components/ui/Button.svelte';
	import Card from '$lib/components/ui/Card.svelte';
	import type { Account } from '$lib/types';

	let date = $state(new Date().toISOString().split('T')[0]);
	let payee = $state('');
	let account = $state('');
	let amount = $state('');
	let sourceAccount = $state('Assets:Cash');
	let accounts = $state<Account[]>([]);
	let saving = $state(false);
	let success = $state(false);

	async function loadAccounts() {
		const res = await fetch('/api/accounts');
		accounts = await res.json();
	}

	async function save() {
		if (!date || !payee || !account || !amount) return;
		saving = true;
		const paisa = Math.round(parseFloat(amount) * 100);
		if (isNaN(paisa) || paisa === 0) return;

		await fetch('/transactions', {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({
				date,
				payee,
				postings: [
					{ account, amount: paisa, commodity: 'INR' },
					{ account: sourceAccount, amount: -paisa, commodity: 'INR' }
				]
			})
		});

		saving = false;
		success = true;
		payee = '';
		amount = '';
		setTimeout(() => (success = false), 3000);
	}

	$effect(() => {
		loadAccounts();
	});
</script>

<div class="space-y-6">
	<h1 class="text-3xl font-black" style="font-feature-settings: 'calt'">Manual Entry</h1>

	<Card>
		{#if success}
			<p class="text-[#054d28] mb-4">Transaction saved!</p>
		{/if}
		<form class="space-y-4" onsubmit={(e) => { e.preventDefault(); save(); }}>
			<div class="grid grid-cols-2 gap-4">
				<div>
					<label class="text-sm font-medium text-[#454745]">Date</label>
					<input
						type="date"
						bind:value={date}
						class="mt-1 block w-full rounded-[10px] border border-[rgba(14,15,12,0.12)] px-4 py-2"
					/>
				</div>
				<div>
					<label class="text-sm font-medium text-[#454745]">Payee</label>
					<input
						type="text"
						bind:value={payee}
						placeholder="e.g. Tea Stall"
						class="mt-1 block w-full rounded-[10px] border border-[rgba(14,15,12,0.12)] px-4 py-2"
					/>
				</div>
			</div>
			<div class="grid grid-cols-3 gap-4">
				<div>
					<label class="text-sm font-medium text-[#454745]">Category (Account)</label>
					<select
						bind:value={account}
						class="mt-1 block w-full rounded-[10px] border border-[rgba(14,15,12,0.12)] px-4 py-2"
					>
						<option value="">Select...</option>
						{#each accounts.filter((a) => a.type === 'expense') as a}
							<option value={a.name}>{a.name}</option>
						{/each}
					</select>
				</div>
				<div>
					<label class="text-sm font-medium text-[#454745]">Amount (INR)</label>
					<input
						type="number"
						step="0.01"
						bind:value={amount}
						placeholder="0.00"
						class="mt-1 block w-full rounded-[10px] border border-[rgba(14,15,12,0.12)] px-4 py-2"
					/>
				</div>
				<div>
					<label class="text-sm font-medium text-[#454745]">Source Account</label>
					<select
						bind:value={sourceAccount}
						class="mt-1 block w-full rounded-[10px] border border-[rgba(14,15,12,0.12)] px-4 py-2"
					>
						{#each accounts.filter((a) => a.type === 'asset' || a.type === 'liability') as a}
							<option value={a.name}>{a.name}</option>
						{/each}
					</select>
				</div>
			</div>
			<Button type="submit" disabled={saving || !payee || !account || !amount}>Save Transaction</Button>
		</form>
	</Card>
</div>
