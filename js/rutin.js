$("addrec").elements.type.onchange = recOpts;
on("addrec", (v) => {
  const mv = v.type === "transfer";
  if (mv && v.account_id === v.to_account_id) throw Error("Pilih rekening tujuan yang berbeda.");
  return q(
    db
      .from("recurring_transactions")
      .insert({
        ...v,
        to_account_id: mv ? v.to_account_id : null,
        category_id: mv ? null : v.category_id || null,
        start_date: v.next_run_date,
      }),
  );
});
async function advance(r) {
  await q(
    db
      .from("recurring_transactions")
      .update({ next_run_date: nextDate(r.next_run_date, r.frequency, +r.start_date.slice(8)) })
      .eq("id", r.id),
  );
}
async function record(r) {
  if (!D.acc.some((a) => a.id === r.account_id && a.is_active))
    throw Error("Rekeningnya nonaktif. Ubah jadwal ini dulu.");
  const { error } = await db
    .from("transactions")
    .insert({
      type: r.type,
      amount: r.amount,
      account_id: r.account_id,
      to_account_id: r.to_account_id,
      category_id: r.category_id,
      description: r.name,
      trx_date: r.next_run_date,
      recurring_id: r.id,
      recurring_run_date: r.next_run_date,
    });
  if (error && error.code !== "23505") throw error;
  await advance(r);
}
$("copybud").onclick = () =>
  run(async () => {
    const [y, m] = $("month").value.split("-").map(Number),
      old = await q(
        db
          .from("budgets")
          .select("category_id,amount")
          .eq("year", m > 1 ? y : y - 1)
          .eq("month", m > 1 ? m - 1 : 12),
      );
    if (!old.length) throw Error("Bulan lalu belum punya budget.");
    await q(
      db.from("budgets").upsert(
        old.map((b) => ({ ...b, year: y, month: m })),
        { onConflict: "user_id,category_id,month,year", ignoreDuplicates: true },
      ),
    );
  }, "Budget disalin. Yang sudah ada tidak diubah.");
function go(type, cat, date) {
  $("ftype").value = type;
  $("fcat").value = cat;
  $("fdate").value = date;
  $("facc").value = "";
  $("find").value = "";
  list();
  document.querySelector('nav [data-p="trx"]').click();
}
$("freset").onclick = () => go("", "", "");
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-m],[data-cat],[data-day],[data-run],[data-skip],[data-type]");
  if (!b) return;
  const d = b.dataset;
  if (d.m) {
    $("month").value = d.m;
    run(() => {});
  } else if (d.cat) go("expense", d.cat, "");
  else if (d.day) go("expense", "", d.day);
  else if (d.type) go(d.type, "", "");
  else {
    const r = D.rec.find((x) => x.id == (d.run || d.skip));
    if (b.disabled || (d.skip && !confirm("Lewati jadwal tanggal " + r.next_run_date + "?"))) return;
    b.disabled = true;
    run(() => (d.run ? record(r) : advance(r)), d.run ? "Transaksi dicatat" : "Jadwal dilewati");
  }
});
