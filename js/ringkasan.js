// Bagian atas dashboard: uang aman dipakai, antrean tugas, budget, tabungan, dan tombol utama.
function ringkasan({ acc, rec, debts, dp, goals, sav, buds, cat, now, isNow, saved, spent }) {
  const [y, m, day] = today.split('-').map(Number),
    last = new Date(Date.UTC(y, m, 0)).getUTCDate(),
    end = today.slice(0, 8) + last,
    active = acc.filter((a) => a.is_active),
    balance = active.reduce((s, a) => s + Number(a.balance), 0),
    locked = goals.filter((g) => active.some((a) => a.id === g.account_id)).reduce((s, g) => s + saved(g), 0),
    left = (d) => d.principal - sum(dp.filter((p) => p.debt_id === d.id)),
    owed = debts.filter((d) => d.kind === 'debt' && d.status !== 'paid' && d.due_date),
    debtSum = owed.filter((d) => d.due_date <= end).reduce((s, d) => s + left(d), 0),
    due = [];
  let bills = 0;
  for (const r of rec.filter((r) => r.is_active && r.type === 'expense')) {
    for (let d = r.next_run_date; d <= end && (!r.end_date || d <= r.end_date); d = nextDate(d, r.frequency, +r.start_date.slice(8)))
      bills += Number(r.amount);
  }
  const free = balance - locked - bills - debtSum;

  $('safe').dataset.ok = 1;
  $('safe').innerHTML = !active.length
    ? `<h2>Mulai dari saldo rekeningmu.</h2><button class="b" data-p="acc">Tambah rekening</button>`
    : `<p>${free < 0 ? 'Kurang untuk tagihan bulan ini' : 'Aman dipakai per hari'}</p>
<h2 class="${free < 0 ? 'out' : ''}">${rp(free < 0 ? -free : free / (last - day + 1))}</h2>
<small>Sampai tanggal ${last}</small>
<details><summary>Lihat cara hitungnya</summary>${row('Saldo rekening aktif', rp(balance))}${row('Dana tabungan', rp(-locked))}${row('Tagihan rutin', rp(-bills))}${row('Utang jatuh tempo', rp(-debtSum))}${row('Sisa', rp(free))}<small>Sisa dibagi ${last - day + 1} hari. Pemasukan yang belum masuk tidak dihitung.</small></details>`;

  // antrean tugas, urut prioritas
  for (const r of rec)
    if (r.is_active && r.next_run_date <= today && (!r.end_date || r.next_run_date <= r.end_date))
      due.push({
        text: r.name,
        sub: `${r.next_run_date}, ${rp(r.amount)}`,
        label: 'Catat',
        attr: `data-run="${r.id}"`,
        skip: r.id,
      });
  const soon = new Date(Date.parse(today) + 14 * 864e5).toISOString().slice(0, 10);
  for (const d of owed)
    if (d.due_date <= soon && left(d) > 0)
      due.push({ text: `Bayar ${d.party}`, sub: `${d.due_date}, ${rp(left(d))}`, label: 'Bayar', attr: 'data-p="debt"' });
  if (isNow)
    for (const b of buds)
      if (spent(b) > b.amount)
        due.push({ text: `Budget ${nm(cat, b.category_id)} terlewati`, sub: rp(spent(b) - b.amount), label: 'Atur', attr: 'data-p="bud"' });
  const open = goals.some((g) => saved(g) < g.target_amount);
  if (isNow && open && now.in && !sav.some((x) => x.type === 'savings_deposit' && x.trx_date.startsWith(today.slice(0, 7))))
    due.push({ text: 'Belum menabung bulan ini', sub: 'Pemasukan sudah masuk', label: 'Setor', attr: 'data-p="sav"' });

  $('due').innerHTML = due.length
    ? `<h3><i data-lucide="list-checks"></i>${due.length} hal untuk dibereskan</h3>` +
      due.map((t) => `<div class="row"><div><span class="ic"><i data-lucide="${{ Catat: 'repeat', Bayar: 'calendar-clock', Atur: 'triangle-alert', Setor: 'piggy-bank' }[t.label]}"></i></span>${esc(t.text)}<small>${esc(t.sub)}</small></div><div><button class="b" ${t.attr}>${t.label}</button>${t.skip ? ` <button class="x" data-skip="${t.skip}">Lewati</button>` : ''}</div></div>`).join('')
    : '<small>Tidak ada yang mendesak.</small>';
  $('mbud').innerHTML = buds.length
    ? buds.map((b) => row(nm(cat, b.category_id), Math.round((spent(b) / b.amount) * 100 || 0) + '%', spent(b) > b.amount ? 'out' : '') + bar((spent(b) / b.amount) * 100, spent(b) > b.amount ? 'var(--out)' : 'var(--accent)')).join('')
    : '<small>Belum ada batas bulan ini.</small><button class="x" data-p="bud">Atur budget</button>';
  $('msav').innerHTML = goals.length
    ? goals.map((g) => row(g.name, Math.round((saved(g) / g.target_amount) * 100) + '%') + bar((saved(g) / g.target_amount) * 100, 'var(--accent)')).join('')
    : '<small>Belum ada target.</small><button class="x" data-p="sav">Buat target</button>';

  // satu tombol utama yang mengikuti antrean teratas
  const cta = $('cta'),
    top = due[0];
  cta.disabled = false;
  delete cta.dataset.run;
  cta.textContent = !top ? 'Catat transaksi' : `${top.label}: ${top.text}`;
  cta.onclick = null;
  if (top?.skip) cta.dataset.run = top.skip;
  else
    cta.onclick = () => {
      const page = top?.attr.match(/data-p="(\w+)"/)[1];
      if (page) document.querySelector(`nav [data-p="${page}"]`).click();
      else $('fab').click();
    };
  window.lucide?.createIcons(); // tanpa CDN ikon, aplikasi tetap jalan
}
