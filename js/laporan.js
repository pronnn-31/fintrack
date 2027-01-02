const rf = () => ({
  th: $("rmode").value === "y",
  v: $("rmode").value === "y" ? $("ryear").value : $("rmonth").value,
});
let CSV = [];
async function report() {
  try {
    const { th, v } = rf();
    $("rmonth").hidden = th;
    $("ryear").hidden = !th;
    const start = th ? v + "-01-01" : v + "-01",
      end = th ? v + "-12-31" : new Date(Date.UTC(+v.slice(0, 4), +v.slice(5), 0)).toISOString().slice(0, 10);
    const [acc, cat, trx, goals, debts, pays, buds] = await Promise.all(
      ["accounts", "categories", "transactions", "savings_goals", "debts", "debt_payments", "budgets"].map(
        all,
      ),
    );
    const per = trx.filter((t) => t.trx_date >= start && t.trx_date <= end),
      N = (x) => Number(x || 0);
    const of = (...k) => sum(per.filter((t) => k.includes(t.type)));
    const snap = (ok) => {
      const T = trx.filter((t) => ok(t.trx_date));
      const bal = acc
        .map((a) => [
          a.name,
          T.reduce((s, t) => {
            if (t.account_id === t.to_account_id) return s;
            if (t.to_account_id === a.id) return s + (t.type === "savings_withdrawal" ? -1 : 1) * t.amount;
            if (t.account_id !== a.id) return s;
            return s + (PLUS.includes(t.type) ? 1 : -1) * t.amount;
          }, N(a.opening_balance)),
        ])
        .filter((x) => x[1]);
      const tab = goals
        .filter((g) => !g.account_id)
        .map((g) => [
          "Tabungan tunai: " + g.name,
          T.filter((t) => t.savings_goal_id === g.id).reduce(
            (s, t) => s + (t.type === "savings_withdrawal" ? -1 : 1) * t.amount,
            N(g.opening_amount),
          ),
        ])
        .filter((x) => x[1]);
      const sisa = (k) =>
        debts
          .filter((d) => d.kind === k && ok(d.start_date))
          .map((d) => {
            const p = pays.filter((p) => p.debt_id === d.id);
            return [
              d.party,
              d.status === "paid" && !p.length ? 0 : d.principal - sum(p.filter((x) => ok(x.pay_date))),
            ];
          })
          .filter((x) => x[1]);
      return { bal, tab, piutang: sisa("receivable"), utang: sisa("debt") };
    };
    const A = snap((d) => d < start),
      B = snap((d) => d <= end),
      tot = (l) => l.reduce((s, x) => s + x[1], 0);
    const aset = (x) => tot(x.bal) + tot(x.tab) + tot(x.piutang),
      net = (x) => aset(x) - tot(x.utang);
    const byCat = (type) => {
      const m = {};
      per
        .filter((t) => t.type === type)
        .forEach((t) => {
          const c = cat.find((c) => c.id === t.category_id),
            k = (c?.group_name || "lainnya") + "|" + (c?.name || "Tanpa kategori");
          m[k] = (m[k] || 0) + N(t.amount);
        });
      return Object.entries(m).sort();
    };
    const inc = of("income"),
      exp = of("expense"),
      sur = inc - exp;
    const cash = per.filter((t) => !t.to_account_id);
    const net2 = (a, b) => sum(cash.filter((t) => t.type === a)) - sum(cash.filter((t) => t.type === b));
    const tabung = net2("savings_deposit", "savings_withdrawal");
    const kasA = tot(A.bal),
      kasB = tot(B.bal);
    CSV = [];
    const sec = (title, rows) => {
      CSV.push([title]);
      rows.forEach((r) => CSV.push([r[0], r[1]]));
      return `<div class="c"><h3>${title}</h3><table>${rows.map(([l, n, b]) => `<tr${b ? ' style="font-weight:800"' : ""}><td>${esc(l)}<td style="text-align:right">${typeof n === "number" ? rp(n) : esc(n ?? "")}`).join("")}</table></div>`;
    };
    const exRows = [];
    let g;
    for (const [k, n] of byCat("expense")) {
      const [gr, nmx] = k.split("|");
      if (gr !== g) {
        g = gr;
        exRows.push([
          gr.toUpperCase(),
          sum(
            per.filter(
              (t) =>
                t.type === "expense" &&
                (cat.find((c) => c.id === t.category_id)?.group_name || "lainnya") === gr,
            ),
          ),
          1,
        ]);
      }
      exRows.push(["— " + nmx, n]);
    }
    let h = sec(`Laporan Arus Kas · ${start} s.d. ${end}`, [
      ["PEMASUKAN", "", 1],
      ...byCat("income").map(([k, n]) => [k.split("|")[1], n]),
      ["Total pemasukan", inc, 1],
      ["PENGELUARAN", "", 1],
      ...exRows,
      ["Total pengeluaran", exp, 1],
      ["Surplus / (defisit)", sur, 1],
      ["Tabungan tunai (bersih)", -tabung],
      ["Pinjaman diterima", of("loan_receive")],
      ["Pembayaran utang", -of("debt_payment")],
      ["Pinjaman diberikan", -of("loan_give")],
      ["Piutang diterima", of("receivable_receipt")],
      ["Kenaikan / (penurunan) kas", kasB - kasA, 1],
      ["Kas awal periode", kasA],
      ["Kas akhir periode", kasB, 1],
    ]);
    h += sec(`Neraca (Posisi Keuangan) per ${end}`, [
      ["ASET", "", 1],
      ...B.bal,
      ...B.tab,
      ...B.piutang.map((x) => ["Piutang: " + x[0], x[1]]),
      ["Total aset", aset(B), 1],
      ["KEWAJIBAN", "", 1],
      ...B.utang,
      ["Total kewajiban", tot(B.utang), 1],
      ["KEKAYAAN BERSIH", net(B), 1],
      ["Perubahan selama periode", net(B) - net(A)],
    ]);
    const mon = new Set(per.filter((t) => t.type === "expense").map((t) => t.trx_date.slice(0, 7))).size || 1,
      avg = exp / mon;
    const dar = goals
      .filter((g) => /darurat/i.test(g.name))
      .reduce(
        (s, g) =>
          s +
          trx
            .filter((t) => t.savings_goal_id === g.id && t.trx_date <= end)
            .reduce((a, t) => a + (t.type === "savings_withdrawal" ? -1 : 1) * t.amount, N(g.opening_amount)),
        0,
      );
    const menabung =
      of("savings_deposit") -
      of("savings_withdrawal") +
      sum(
        per.filter(
          (t) => t.type === "expense" && cat.find((c) => c.id === t.category_id)?.group_name === "investasi",
        ),
      );
    const pc = (a, b) => (b > 0 ? (a / b) * 100 : null),
      ratio = (l, x, u, good, t) => [
        l,
        x === null ? "-" : `${x.toFixed(1)}${u} (acuan ${t}) ${good(x) ? "✅" : "⚠️"}`,
      ];
    h += sec("Rasio Kesehatan Keuangan", [
      ratio("Rasio menabung", pc(menabung, inc), "%", (x) => x >= 10, "min. 10%"),
      ratio("Dana darurat", avg ? dar / avg : null, " bulan", (x) => x >= 3, "3–6 bulan"),
      ratio("Likuiditas (kas / pengeluaran)", avg ? kasB / avg : null, " bulan", (x) => x >= 3, "3–6 bulan"),
      ratio("Cicilan utang / pemasukan", pc(of("debt_payment"), inc), "%", (x) => x <= 30, "maks. 30%"),
      ratio("Utang / aset", pc(tot(B.utang), aset(B)), "%", (x) => x <= 50, "maks. 50%"),
    ]);
    const bl = {};
    buds
      .filter((b) => {
        const k = b.year + "-" + String(b.month).padStart(2, "0");
        return th ? b.year == v : k === v;
      })
      .forEach((b) => (bl[b.category_id] = (bl[b.category_id] || 0) + N(b.amount)));
    h += sec(
      "Anggaran vs Realisasi",
      Object.entries(bl).map(([id, a]) => {
        const months = new Set(
          buds
            .filter(
              (b) =>
                b.category_id == id &&
                (th ? b.year == v : b.month == +v.slice(5) && b.year == +v.slice(0, 4)),
            )
            .map((b) => b.month),
        );
        const r = sum(
          per.filter(
            (t) => t.type === "expense" && t.category_id == id && months.has(+t.trx_date.slice(5, 7)),
          ),
        );
        return [nm(cat, +id), `${rp(r)} / ${rp(a)} (${Math.round((r / a) * 100)}%)`];
      }),
    );
    if (th)
      h += sec(
        "Ringkasan per Bulan (surplus)",
        [...Array(12)].map((_, i) => {
          const k = v + "-" + String(i + 1).padStart(2, "0"),
            p = per.filter((t) => t.trx_date.startsWith(k)),
            a = sum(p.filter((t) => t.type === "income")),
            b = sum(p.filter((t) => t.type === "expense"));
          return [`${k} · masuk ${rp(a)} · keluar ${rp(b)}`, a - b];
        }),
      );
    $("rbody").innerHTML = h;
  } catch (e) {
    say("Gagal membuat laporan: " + e.message);
  }
}
$("rmonth").value = today.slice(0, 7);
$("ryear").value = today.slice(0, 4);
["rmode", "rmonth", "ryear"].forEach((i) => ($(i).onchange = report));
document.querySelector('[data-p="rep"]').addEventListener("click", report);
$("print").onclick = () => window.print();
$("csv").onclick = () => {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob(
      [
        "\ufeff" +
          CSV.map((r) =>
            r
              .map((x) => {
                let t = String(x ?? "");
                if (typeof x === "string" && /^[=+\-@]/.test(t)) t = "'" + t;
                return '"' + t.replace(/"/g, '""') + '"';
              })
              .join(";"),
          ).join("\r\n"),
      ],
      { type: "text/csv" },
    ),
  );
  a.download = `laporan-${rf().v}.csv`;
  a.click();
};
