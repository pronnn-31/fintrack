function options() {
  const t = f.type.value,
    fill = (s, l) => s.replaceChildren(...l.map((x) => new Option(x.name, x.id))),
    acc = D.acc.filter((a) => a.is_active);
  fill(f.account_id, acc);
  fill(f.to_account_id, acc);
  fill(
    f.category_id,
    D.cat.filter((c) => c.kind === t && c.is_active),
  );
  f.to_account_id.hidden = t !== "transfer";
  f.category_id.hidden = t === "transfer";
}
function item(t, del) {
  const plus = PLUS.includes(t.type),
    mv = t.type === "transfer";
  return row(
    t.description || nm(D.cat, t.category_id) || t.type.replaceAll("_", " "),
    (mv ? "" : plus ? "+ " : "- ") +
      rp(t.amount) +
      (del && ["income", "expense", "transfer"].includes(t.type)
        ? ` <button class="x" data-del="${t.id}">Hapus</button>`
        : ""),
    mv ? "" : plus ? "in" : "out",
    t.trx_date + " · " + nm(D.acc, t.account_id),
  );
}
async function load() {
  const sel = $("month").value || today.slice(0, 7);
  $("month").value = sel;
  const [y, m] = sel.split("-").map(Number);
  const months = [...Array(6)].map((_, i) => new Date(Date.UTC(y, m - 6 + i, 1)).toISOString().slice(0, 7));
  const end = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
  const [acc, cat, trx, goals, sav] = await Promise.all([
    q(db.from("account_balances").select("*").order("id")),
    q(db.from("categories").select("*").order("name")),
    pages(() =>
      db
        .from("transactions")
        .select("*")
        .gte("trx_date", months[0] + "-01")
        .lte("trx_date", end)
        .order("trx_date", { ascending: false })
        .order("id", { ascending: false }),
    ),
    q(db.from("savings_goals").select("*").eq("is_active", true).order("id")),
    pages(() =>
      db
        .from("transactions")
        .select("*")
        .not("savings_goal_id", "is", null)
        .order("trx_date", { ascending: false })
        .order("id", { ascending: false }),
    ),
  ]);
  D = { acc, cat };
  const S = months.map((k) => {
    const t = trx.filter((x) => x.trx_date.startsWith(k));
    return {
      k,
      t,
      in: sum(t.filter((x) => x.type === "income")),
      out: sum(t.filter((x) => x.type === "expense")),
    };
  });
  const now = S[5],
    prev = S[4],
    saldo = sum(acc.filter((a) => a.is_active).map((a) => ({ amount: a.balance })));
  const saved = (g) =>
    Number(g.opening_amount) +
    sav
      .filter((x) => x.savings_goal_id === g.id)
      .reduce((s, x) => s + (x.type === "savings_withdrawal" ? -1 : 1) * x.amount, 0);
  const target = sum(goals.map((g) => ({ amount: g.target_amount }))),
    have = goals.reduce((s, g) => s + saved(g), 0),
    pct = target ? Math.round((have / target) * 100) : 0;
  const diff = (k) =>
    prev[k]
      ? `${now[k] >= prev[k] ? "↑ +" : "↓ "}${Math.round((now[k] / prev[k] - 1) * 100)}% dari bulan lalu`
      : "Belum ada data bulan lalu";
  const spark = (k, c) => {
    const max = Math.max(1, ...S.map((s) => s[k]));
    return `<svg viewBox="0 0 100 34" preserveAspectRatio="none"><polyline fill="none" stroke="${c}" stroke-width="2" points="${S.map((s, i) => i * 20 + "," + (32 - (s[k] / max) * 28)).join(" ")}"/></svg>`;
  };
  const card = (c, t, v, extra) =>
    `<div class="c ${c}"${c === "blue" ? ' data-type="income"' : c === "red" && t.includes("Total") ? ' data-type="expense"' : ""}>${t}<strong>${v}</strong>${extra}</div>`;
  $("cards").innerHTML =
    card("blue", "👛 Total Pemasukan", rp(now.in), `<small>${diff("in")}</small>` + spark("in", "#3568e8")) +
    card(
      "red",
      "🛒 Total Pengeluaran",
      rp(now.out),
      `<small>${diff("out")}</small>` + spark("out", "#d5303e"),
    ) +
    card("green", "🐷 Saldo Saat Ini", rp(saldo), "<small>Semua rekening aktif</small>") +
    card(
      "purple",
      "🎯 Target Menabung",
      rp(target),
      bar(pct, "#6b46c1") + `<small>${pct}% terkumpul (${rp(have)})</small>`,
    );
  const max = Math.max(1, ...S.flatMap((s) => [s.in, s.out]));
  const pts = (k) => S.map((x, i) => 4 + i * 18.4 + "," + (56 - (x[k] / max) * 52)).join(" ");
  $("trend").innerHTML = S.map((x) => {
    const l = new Date(x.k + "-02").toLocaleDateString("id-ID", { month: "short" });
    return `<button class="link col${x.k === sel ? " on" : ""}" data-m="${x.k}" aria-label="${l}: masuk ${rp(x.in)}, keluar ${rp(x.out)}" title="Masuk ${rp(x.in)}&#10;Keluar ${rp(x.out)}"><div><i style="height:${(x.in / max) * 100}%;background:#3568e8"></i><i style="height:${(x.out / max) * 100}%;background:#f39c3d"></i></div><small class="v">${short(x.out)}</small><small>${l}</small></button>`;
  }).join("");
  const by = {};
  now.t
    .filter((x) => x.type === "expense")
    .forEach((x) => {
      const n = nm(cat, x.category_id) || "Tanpa kategori";
      by[n] = (by[n] || 0) + Number(x.amount);
    });
  let parts = Object.entries(by).sort((a, b) => b[1] - a[1]);
  if (parts.length > 5)
    parts = [...parts.slice(0, 4), ["Kategori lain", parts.slice(4).reduce((s, p) => s + p[1], 0)]];
  let at = 0;
  const cid = (n) => cat.find((c) => c.name === n && c.kind === "expense")?.id ?? "";
  const stops = parts.map((p, i) => `${COL[i]} ${at}% ${(at += (p[1] / now.out) * 100)}%`);
  $("donut").innerHTML = parts.length
    ? `<div class="donut" style="background:conic-gradient(${stops})"><span>${rp(now.out)}</span></div>` +
      parts
        .map(
          (p, i) =>
            `<button class="link row" data-cat="${cid(p[0])}"><span><span class="dot" style="background:${COL[i]}"></span>${esc(p[0])}</span>${Math.round((p[1] / now.out) * 100)}%</button>`,
        )
        .join("")
    : "Belum ada pengeluaran bulan ini.";
  $("top").innerHTML =
    parts
      .map(
        (p, i) =>
          `<button class="link" data-cat="${cid(p[0])}">${row(p[0], rp(p[1]))}${bar((p[1] / now.out) * 100, COL[i])}</button>`,
      )
      .join("") || "Belum ada data.";
  $("recent").innerHTML =
    now.t
      .slice(0, 4)
      .map((t) => item(t))
      .join("") || "Belum ada transaksi.";
  D.now = now.t;
  const keep = (id, l, all) => {
    const el = $(id),
      v = el.value;
    el.replaceChildren(new Option(all, ""), ...l.map((x) => new Option(x.name, x.id)));
    el.value = v;
  };
  keep("fcat", cat, "Semua kategori");
  keep("facc", acc, "Semua akun");
  list();
  const [buds, debts, me, rec] = await Promise.all([
    q(db.from("budgets").select("*").eq("month", m).eq("year", y)),
    q(db.from("debts").select("*").order("status").order("id", { ascending: false })),
    q(db.from("profiles").select("*").single()),
    q(db.from("recurring_transactions").select("*").order("next_run_date")),
  ]);
  D.rec = rec;
  D.me = me;
  $("who").textContent = me.display_name || me.username;
  $("prof").elements.display_name.value = me.display_name;
  const spent = (b) => sum(now.t.filter((t) => t.type === "expense" && t.category_id === b.category_id));
  const total = sum(buds),
    used = buds.reduce((a, b) => a + spent(b), 0),
    up = total ? Math.round((used / total) * 100) : 0;
  $("ring").innerHTML =
    `<div class="donut" style="background:conic-gradient(${up > 100 ? "#d5303e" : "#22a06b"} 0 ${up}%,#e6e9f2 0)"><span>${up}%</span></div><p>${rp(used)} dari ${rp(total)}</p><p>${used <= total ? "✅ Masih dalam batas anggaran." : "⚠️ Anggaran terlampaui."}</p>`;
  $("buds").innerHTML =
    buds
      .map((b, i) => {
        const u = spent(b);
        return (
          row(
            nm(cat, b.category_id),
            rp(u) + " / " + rp(b.amount) + btns("budgets", b.id),
            u > b.amount ? "out" : "",
          ) + bar((u / b.amount) * 100, COL[i % 5])
        );
      })
      .join("") || "Belum ada budget bulan ini.";
  $("addbud").elements.category_id.replaceChildren(
    ...cat.filter((c) => c.kind === "expense" && c.is_active).map((c) => new Option(c.name, c.id)),
  );
  $("accounts").innerHTML =
    row("Total saldo", rp(saldo)) +
    acc
      .map((a) =>
        row(a.name, rp(a.balance) + btns("accounts", a.id), "", a.type + (a.is_active ? "" : " · nonaktif")),
      )
      .join("");
  const dp = await all("debt_payments");
  const sisa = (d) => (d.status === "paid" ? 0 : d.principal - sum(dp.filter((p) => p.debt_id === d.id)));
  const open = (k) => rp(debts.filter((d) => d.kind === k).reduce((a, d) => a + sisa(d), 0));
  $("dsum").innerHTML =
    card("red", "Sisa utang", open("debt"), "") + card("green", "Sisa piutang", open("receivable"), "");
  $("debts").innerHTML =
    "<table><tr><th>Nama<th>Jenis<th>Pokok<th>Sisa<th>Jatuh tempo<th>Aksi</tr>" +
    debts
      .map(
        (d) =>
          `<tr><td>${esc(d.party)}<td>${d.kind === "debt" ? "Utang" : "Piutang"}<td>${rp(d.principal)}<td>${sisa(d) ? rp(sisa(d)) : "Lunas"}<td>${d.due_date || "-"}<td>${btns("debts", d.id)}`,
      )
      .join("") +
    "</table>";
  const pick = (form, n, l, label) =>
    $(form).elements[n].replaceChildren(...l.map((x) => new Option(label(x), x.id)));
  pick(
    "pay",
    "p_debt",
    debts.filter((d) => sisa(d) > 0),
    (d) => `${d.party} (sisa ${rp(sisa(d))})`,
  );
  const place = (g) => (g.account_id ? nm(acc, g.account_id) : "Cash / luar rekening");
  $("goals").innerHTML = goals
    .map((g) => {
      const h = saved(g),
        p = Math.round((h / g.target_amount) * 100);
      return `<div class="c"><h3>${esc(g.name)}</h3><strong>${rp(h)}</strong><small>dari ${rp(g.target_amount)} · disimpan di ${esc(place(g))}</small>${bar(p, "#8b5cf6")}<small>${p}% · kurang ${rp(Math.max(0, g.target_amount - h))}</small>${btns("savings_goals", g.id)}</div>`;
    })
    .join("");
  $("savlist").innerHTML = sav.length
    ? "<table><tr><th>Tanggal<th>Target<th>Aliran<th>Jumlah<th></tr>" +
      sav
        .map((x) => {
          const g = goals.find((y) => y.id === x.savings_goal_id),
            out = x.type === "savings_withdrawal",
            a = nm(acc, x.account_id),
            to = x.to_account_id ? nm(acc, x.to_account_id) : "Cash";
          return `<tr><td>${x.trx_date}<td>${esc(g?.name)}<td>${esc(out ? to + " → " + a : a + " → " + to)}<td class="${out ? "out" : "in"}">${out ? "-" : "+"}${rp(x.amount)}<td><button class="x" data-void="${x.id}">Batalkan</button>`;
        })
        .join("") +
      "</table>"
    : "Belum ada setoran.";
  D.tb = {
    recurring_transactions: rec,
    accounts: acc,
    categories: cat,
    budgets: buds,
    savings_goals: goals,
    debts,
  };
  D.pay = dp;
  D.sav = sav;
  $("goal").elements.account_id.replaceChildren(
    new Option("Disimpan: cash / luar rekening", ""),
    ...acc.map((a) => new Option("Disimpan: " + a.name, a.id)),
  );
  const isNow = sel === today.slice(0, 7),
    day = +today.slice(8),
    dim = new Date(y, m, 0).getDate(),
    ins = [];
  const add = (lv, title, fact, act) => ins.push({ lv, title, fact, act });
  const hist = S.slice(0, 5).filter((x) => x.out > 0),
    avg = hist.length ? hist.reduce((a, x) => a + x.out, 0) / hist.length : now.out;
  if (now.in) {
    const r = ((now.in - now.out) / now.in) * 100;
    add(
      r >= 20 ? 0 : r >= 0 ? 1 : 2,
      "Arus kas",
      `Surplus ${Math.round(r)}% dari pemasukan (${rp(now.in - now.out)}).`,
      r >= 20
        ? "Sisihkan surplus ke tabungan sebelum terpakai."
        : r >= 0
          ? "Upayakan surplus minimal 20% dengan menekan pos keinginan."
          : "Tunda belanja yang tidak mendesak dan cek pos terbesar.",
    );
  } else
    add(
      1,
      "Arus kas",
      "Belum ada pemasukan tercatat di bulan ini.",
      "Catat gaji atau pemasukan lain agar rasio bisa dihitung.",
    );
  const pv = sum(prev.t.filter((t) => t.type === "expense" && (!isNow || +t.trx_date.slice(8) <= day)));
  if (pv) {
    const d = (now.out / pv - 1) * 100;
    add(
      d > 10 ? 1 : 0,
      "Tren belanja",
      `${d >= 0 ? "Naik" : "Turun"} ${Math.abs(Math.round(d))}% dibanding ${isNow ? "periode yang sama " : ""}bulan lalu.`,
      d > 10 ? "Periksa apakah kenaikan ini rutin atau sekali saja." : "Pertahankan pola ini.",
    );
  }
  if (isNow && day >= 7 && day < dim && now.out)
    add(
      now.in && (now.out / day) * dim > now.in ? 2 : 0,
      "Proyeksi akhir bulan",
      `Dengan laju sekarang, pengeluaran sekitar ${rp((now.out / day) * dim)}.`,
      "Perkiraan kasar: tagihan besar sekali bayar bisa membuatnya terlalu tinggi.",
    );
  if (parts.length) {
    const p = parts[0],
      sh = (p[1] / now.out) * 100;
    add(
      sh > 40 ? 1 : 0,
      "Konsentrasi pengeluaran",
      `${p[0]} menyerap ${Math.round(sh)}% pengeluaran.`,
      sh > 40 ? "Pos ini paling berpengaruh jika ingin berhemat." : "Sebaran pengeluaran cukup merata.",
    );
  }
  const over = buds.filter((b) => spent(b) >= b.amount * 0.8);
  if (buds.length)
    add(
      over.some((b) => spent(b) > b.amount) ? 2 : over.length ? 1 : 0,
      "Disiplin anggaran",
      over.length
        ? over.map((b) => `${nm(cat, b.category_id)} ${Math.round((spent(b) / b.amount) * 100)}%`).join(", ")
        : "Semua pos di bawah 80%.",
      over.length ? "Rem belanja pada pos tersebut sampai akhir bulan." : "Anggaran terkendali.",
    );
  else add(1, "Disiplin anggaran", "Belum ada budget bulan ini.", "Buat budget minimal untuk pos terbesar.");
  const ef = goals.filter((g) => /darurat/i.test(g.name)).reduce((a, g) => a + saved(g), 0);
  if (avg) {
    const b = ef / avg;
    add(
      b >= 3 ? 0 : b >= 1 ? 1 : 2,
      "Dana darurat",
      `Cukup untuk ${b.toFixed(1)} bulan pengeluaran rata-rata.`,
      b >= 3 ? "Sudah di rentang aman 3–6 bulan." : `Tambah ${rp(avg * 3 - ef)} untuk mencapai 3 bulan.`,
    );
  }
  const pay = sum(now.t.filter((t) => t.type === "debt_payment"));
  if (now.in && pay)
    add(
      pay / now.in > 0.3 ? 2 : 0,
      "Beban cicilan",
      `${Math.round((pay / now.in) * 100)}% dari pemasukan.`,
      pay / now.in > 0.3 ? "Di atas batas sehat 30%, hindari utang baru." : "Masih di bawah batas 30%.",
    );
  const soon = debts.filter(
    (d) =>
      d.kind === "debt" &&
      sisa(d) > 0 &&
      d.due_date &&
      (new Date(d.due_date) - new Date(today)) / 864e5 <= 14,
  );
  if (soon.length)
    add(
      2,
      "Jatuh tempo",
      soon.map((d) => `${d.party} ${rp(sisa(d))} (${d.due_date})`).join(", "),
      "Siapkan dananya dari sekarang.",
    );
  const score = Math.round(ins.reduce((a, i) => a + [100, 60, 20][i.lv], 0) / ins.length);
  ins.sort((a, b) => b.lv - a.lv);
  $("insight").innerHTML =
    (now.in
      ? `<p style="font-size:26px;font-weight:800;margin:0">${score}<small style="display:inline"> / 100 · ${score >= 80 ? "Sehat" : score >= 60 ? "Perlu perhatian" : "Waspada"}</small></p>`
      : "<p><b>Skor belum bisa dihitung</b> (belum ada pemasukan)</p>") +
    ins
      .map(
        (i) =>
          `<div style="border-left:3px solid ${["#4ade80", "#fbbf24", "#ff7b86"][i.lv]};padding-left:10px;margin:12px 0"><b>${i.title}</b><div>${esc(i.fact)}</div><small>${i.act}</small></div>`,
      )
      .join("");
  pick("save", "p_goal", goals, (g) => g.name);
  document.querySelectorAll(".sa").forEach((el) => {
    const l = acc.filter((a) => a.is_active).map((a) => new Option(a.name, a.id));
    if (el.classList.contains("opt")) l.push(new Option("Data lama (saldo tidak berubah)", ""));
    el.replaceChildren(...l);
  });
  $("cats").innerHTML = cat
    .map((c) =>
      row(
        c.name,
        (c.kind === "income" ? "Pemasukan" : "Pengeluaran") + btns("categories", c.id),
        "",
        c.group_name + (c.is_active ? "" : " · nonaktif"),
      ),
    )
    .join("");
  $("editbox").hidden = true;
  const FQ = { daily: "Harian", weekly: "Mingguan", monthly: "Bulanan", yearly: "Tahunan" },
    due = rec.filter(
      (r) => r.is_active && r.next_run_date <= today && (!r.end_date || r.next_run_date <= r.end_date),
    );
  $("due").hidden = !due.length;
  $("due").innerHTML =
    `<h3>${due.length} transaksi rutin menunggu dicatat</h3>` +
    due
      .map(
        (r) =>
          `<div class="row"><div>${esc(r.name)}<small>${r.next_run_date}, ${rp(r.amount)}</small></div><div><button class="b" data-run="${r.id}">Catat</button> <button class="x" data-skip="${r.id}">Lewati</button></div></div>`,
      )
      .join("");
  $("reclist").innerHTML = rec.length
    ? "<table><tr><th>Nama<th>Jumlah<th>Frekuensi<th>Berikutnya<th>Aksi</tr>" +
      rec
        .map(
          (r) =>
            `<tr><td>${esc(r.name)}<td class="${r.type === "income" ? "in" : r.type === "expense" ? "out" : ""}">${rp(r.amount)}<td>${FQ[r.frequency]}${r.is_active ? "" : " (nonaktif)"}<td>${r.next_run_date}<td>${btns("recurring_transactions", r.id)}`,
        )
        .join("") +
      "</table>"
    : "Belum ada jadwal. Tambahkan gaji, kos, atau langganan di bawah.";
  const ab = (l) => l.map((a) => [a.id, a.name]);
  FIELDS.recurring_transactions = [
    ["name", "Nama"],
    ["amount", "Jumlah", "number"],
    ["account_id", "Rekening", ab(acc)],
    ["frequency", "Frekuensi", Object.entries(FQ)],
    ["next_run_date", "Tanggal berikutnya", "date"],
    ["end_date", "Berakhir (opsional)", "date"],
    [
      "is_active",
      "Status",
      [
        ["true", "Aktif"],
        ["false", "Nonaktif"],
      ],
    ],
  ];
  recOpts();
  const byDay = Array(dim).fill(0);
  now.t
    .filter((t) => t.type === "expense")
    .forEach((t) => (byDay[+t.trx_date.slice(8) - 1] += Number(t.amount)));
  const dmax = Math.max(1, ...byDay),
    top1 = Math.max(0, ...byDay);
  $("days").innerHTML = byDay
    .map((v, i) => {
      const d = sel + "-" + String(i + 1).padStart(2, "0");
      return `<button class="link col" data-day="${d}" title="${i + 1}: ${rp(v)}" aria-label="Tanggal ${i + 1}: ${rp(v)}"><div><i style="height:${(v / dmax) * 100}%;background:#f39c3d"></i></div><small>${i % 5 ? "&nbsp;" : i + 1}</small></button>`;
    })
    .join("");
  $("daynote").textContent = top1
    ? `Tertinggi ${rp(top1)} pada tanggal ${byDay.indexOf(top1) + 1}. Klik batang untuk melihat rinciannya.`
    : "Belum ada pengeluaran bulan ini.";
  const passed = isNow ? day : dim,
    left = dim - day + 1,
    rest = total - used;
  $("stats").innerHTML =
    card("", "Rata-rata belanja per hari", rp(now.out / passed), "") +
    card(
      "",
      isNow ? "Jatah budget per hari" : "Sisa budget",
      !total ? "Belum ada budget" : rp(isNow ? Math.max(0, rest) / left : rest),
      total && isNow ? `<small>${left} hari tersisa</small>` : "",
    ) +
    card("", "Jumlah transaksi", now.t.length, "");
  options();
  f.trx_date.value ||= today;
}
