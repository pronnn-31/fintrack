const short = (n) =>
  new Intl.NumberFormat("id-ID", { notation: "compact", maximumFractionDigits: 1 }).format(n);
// tanggal berikutnya; hari acuan (anchor) dijaga agar tanggal 31 tidak bergeser setelah Februari
function nextDate(d, f, anchor) {
  const [y, m, day] = d.split("-").map(Number),
    iso = (t) => new Date(t).toISOString().slice(0, 10);
  if (f === "daily" || f === "weekly") return iso(Date.UTC(y, m - 1, day + (f === "daily" ? 1 : 7)));
  const M = m - 1 + (f === "yearly" ? 12 : 1);
  return iso(Date.UTC(y, M, Math.min(anchor, new Date(Date.UTC(y, M + 1, 0)).getUTCDate())));
}
function recOpts() {
  const e = $("addrec").elements,
    t = e.type.value,
    set = (el, l) => {
      const v = el.value;
      opts(el, l, l.some((x) => x.id == v) ? v : "");
    },
    act = (D.acc || []).filter((a) => a.is_active);
  set(e.account_id, act);
  set(e.to_account_id, act);
  set(
    e.category_id,
    (D.cat || []).filter((c) => c.kind === t && c.is_active),
  );
  e.to_account_id.hidden = t !== "transfer";
  e.category_id.hidden = t === "transfer";
}
function list() {
  const t = $("ftype").value,
    c = $("fcat").value,
    a = $("facc").value,
    w = $("find").value.toLowerCase();
  const r = (D.now || []).filter(
    (x) =>
      (!t || x.type === t) &&
      (!c || x.category_id == c) &&
      (!a || x.account_id == a || x.to_account_id == a) &&
      (!$("fdate").value || x.trx_date === $("fdate").value) &&
      (x.description || nm(D.cat, x.category_id)).toLowerCase().includes(w),
  );
  $("list").innerHTML = r.length
    ? "<table><tr><th>Tanggal<th>Deskripsi<th>Kategori<th>Jumlah<th>Aksi</tr>" +
      r
        .map((x) => {
          const p = PLUS.includes(x.type),
            mv = x.type === "transfer";
          return `<tr><td>${x.trx_date}<td>${esc(x.description || "-")}<td><span class="tag">${esc(nm(D.cat, x.category_id) || x.type.replaceAll("_", " "))}</span><td class="${mv ? "" : p ? "in" : "out"}">${mv ? "" : p ? "+" : "-"}${rp(x.amount)}<td>${["income", "expense", "transfer"].includes(x.type) ? `<button class="x" data-edit="${x.id}">Ubah</button> <button class="x" data-del="${x.id}">Hapus</button>` : `<button class="x" data-void="${x.id}">Batalkan</button>`}`;
        })
        .join("") +
      "</table>"
    : "Tidak ada transaksi.";
}
["ftype", "fcat", "facc", "find", "fdate"].forEach((i) => ($(i).oninput = list));
const on = (id, fn) =>
  ($(id).onsubmit = (e) => {
    e.preventDefault();
    const b = e.submitter,
      v = Object.fromEntries(new FormData(e.target));
    b.disabled = true;
    run(async () => {
      await fn(v);
      e.target.reset();
    }, "Berhasil disimpan").finally(() => (b.disabled = false));
  });
on("addbud", (v) =>
  q(
    db
      .from("budgets")
      .upsert(
        { ...v, month: +$("month").value.slice(5), year: +$("month").value.slice(0, 4) },
        { onConflict: "user_id,category_id,month,year" },
      ),
  ),
);
on("addacc", (v) => q(db.from("accounts").insert({ ...v, opening_date: today })));
const rpc = (fn, v) => q(db.rpc(fn, v));
on("adddebt", (v) =>
  rpc("tambah_utang", {
    p_kind: v.kind,
    p_party: v.party,
    p_amount: v.principal,
    p_date: v.p_date,
    p_due: v.due_date || null,
    p_account: v.p_account || null,
  }),
);
for (const [id, fn] of [
  ["pay", "bayar_utang"],
  ["save", "tabungan"],
])
  on(id, (v) => rpc(fn, { ...v, p_date: v.p_date }));
on("prof", (v) => q(db.from("profiles").update(v).eq("id", D.me.id)));
on("pass", async (v) => {
  const { error } = await db.auth.updateUser(v);
  if (error) throw error;
  alert("Password sudah diganti.");
});
let tm;
const ok = (t) => {
  say(t);
  $("msg").className = "ok";
  tm = setTimeout(() => say(), 3000);
};
const run = async (fn, done) => {
  try {
    clearTimeout(tm);
    $("msg").className = "";
    say();
    await fn();
    await load();
    if (done) ok(done);
  } catch (e) {
    if (!$('safe').dataset.ok) $('safe').innerHTML = 'Gagal memuat. <button class="b" onclick="location.reload()">Coba lagi</button>';
    say(
      e.code === "23503"
        ? "Tidak bisa dihapus karena sudah dipakai. Batalkan transaksinya atau nonaktifkan."
        : e.code === "23505"
          ? "Data dengan nama yang sama sudah ada."
          : "Gagal: " + e.message,
    );
  }
};
function show(s) {
  $("login").hidden = !!s;
  $("app").hidden = !s;
  if (s) run(() => {});
}
document.addEventListener("click", (e) => {
  const p = e.target.dataset.p,
    d = e.target.dataset.del;
  if (p) {
    document.querySelectorAll("section").forEach((s) => (s.hidden = s.id !== p));
    document.querySelectorAll("nav button").forEach((b) => b.classList.toggle("on", b.dataset.p === p));
    $("title").textContent = document.querySelector(`nav [data-p="${p}"]`)?.textContent || "Input transaksi";
    scrollTo(0, 0);
  }
  if (d && confirm("Hapus transaksi ini?"))
    run(() => q(db.from("transactions").delete().eq("id", d)), "Transaksi dihapus");
});
f.type.onchange = options;
$("month").onchange = () => run(() => {});
let editId;
$("add").onsubmit = (e) => {
  e.preventDefault();
  const mv = f.type.value === "transfer";
  if (mv && f.account_id.value === f.to_account_id.value) return say("Pilih rekening tujuan yang berbeda.");
  run(async () => {
    await q(
      db
        .from("transactions")
        .update({
          type: f.type.value,
          amount: f.amount.value,
          account_id: f.account_id.value,
          to_account_id: mv ? f.to_account_id.value : null,
          category_id: mv ? null : f.category_id.value || null,
          trx_date: f.trx_date.value,
          description: f.description.value.trim() || null,
        })
        .eq("id", editId),
    );
    $("editbox").hidden = true;
  }, "Perubahan disimpan");
};
$("cancel").onclick = () => ($("editbox").hidden = true);
const opts = (el, l, v) => {
  el.replaceChildren(...l.map((x) => new Option(x.name, x.id)));
  if (v) el.value = v;
};
function addRow() {
  const prev = $("rows").lastElementChild?.children,
    r = document.createElement("div");
  r.className = "r";
  r.innerHTML =
    '<input type="date" aria-label="Tanggal"><select aria-label="Jenis"><option value="expense">Pengeluaran</option><option value="income">Pemasukan</option><option value="transfer">Transfer</option></select><input type="number" min="1" step="any" placeholder="Jumlah" aria-label="Jumlah"><select aria-label="Rekening"></select><select aria-label="Kategori atau tujuan"></select><input placeholder="Keterangan" maxlength="150"><button class="x">Buang</button>';
  const [date, type, , acc, cat, , x] = r.children,
    act = D.acc.filter((a) => a.is_active);
  date.value = prev ? prev[0].value : today;
  if (prev) type.value = prev[1].value;
  opts(acc, act, prev?.[3].value);
  const fill = () =>
    opts(
      cat,
      type.value === "transfer"
        ? act.map((a) => ({ id: a.id, name: "Ke " + a.name }))
        : D.cat.filter((c) => c.kind === type.value && c.is_active),
    );
  type.onchange = () => {
    fill();
    total();
  };
  fill();
  x.onclick = () => {
    r.remove();
    total();
  };
  $("rows").append(r);
}
const filled = () => [...$("rows").children].filter((r) => r.children[2].value);
function total() {
  const l = filled(),
    t = (k) =>
      rp(l.filter((r) => r.children[1].value === k).reduce((a, r) => a + Number(r.children[2].value), 0));
  $("total").textContent = `${l.length} transaksi · Keluar ${t("expense")} · Masuk ${t("income")}`;
}
const more = (n) => {
  if (!D.acc) return;
  while (n--) addRow();
  total();
};
$("more1").onclick = () => more(1);
$("more5").onclick = () => more(5);
$("rows").oninput = total;
$("fab").addEventListener("click", () => {
  if (!$("rows").children.length) more(5);
});
$("saveall").onclick = () => {
  const l = filled(),
    data = [];
  if (!l.length) return say("Isi jumlah minimal satu baris.");
  for (const [i, r] of l.entries()) {
    const [d, t, n, a, c] = [...r.children].map((x) => x.value),
      mv = t === "transfer";
    if (!d || !(n > 0) || !a || !c || (mv && a === c)) return say(`Periksa baris terisi ke-${i + 1}.`);
    data.push({
      trx_date: d,
      type: t,
      amount: n,
      account_id: a,
      to_account_id: mv ? c : null,
      category_id: mv ? null : c,
      description: r.children[5].value.trim() || null,
    });
  }
  $("saveall").disabled = true;
  run(async () => {
    await q(db.from("transactions").insert(data));
    $("rows").replaceChildren();
    more(5);
    $("month").value = data
      .map((x) => x.trx_date)
      .sort()
      .pop()
      .slice(0, 7);
  }, data.length + " transaksi tersimpan").finally(() => ($("saveall").disabled = false));
};
const btns = (t, id) =>
  ` <button class="x" data-crud="${t}" data-id="${id}">Ubah</button> <button class="x" data-crud="${t}" data-id="${id}" data-rm="1">Hapus</button>`;
on("goal", (v) =>
  q(
    db
      .from("savings_goals")
      .insert({ ...v, opening_amount: v.opening_amount || 0, account_id: v.account_id || null }),
  ),
);
const FIELDS = {
  accounts: [
    ["name", "Nama"],
    [
      "type",
      "Jenis",
      [
        ["bank", "Bank"],
        ["ewallet", "E-wallet"],
        ["cash", "Tunai"],
        ["other", "Lainnya"],
      ],
    ],
    ["opening_balance", "Saldo awal", "number"],
    [
      "is_active",
      "Status",
      [
        ["true", "Aktif"],
        ["false", "Nonaktif"],
      ],
    ],
  ],
  categories: [
    ["name", "Nama"],
    [
      "is_active",
      "Status",
      [
        ["true", "Aktif"],
        ["false", "Nonaktif"],
      ],
    ],
  ],
  budgets: [["amount", "Jumlah anggaran", "number"]],
  savings_goals: [
    ["name", "Nama"],
    ["target_amount", "Target", "number"],
    ["opening_amount", "Terkumpul sebelum dicatat", "number"],
    ["target_date", "Target tanggal", "date"],
  ],
  debts: [
    ["party", "Nama"],
    ["due_date", "Jatuh tempo", "date"],
    ["note", "Catatan"],
  ],
};
let cur;
function openEdit(t, row) {
  cur = { t, id: row.id };
  const form = $("ef");
  form.innerHTML = "<h3>Ubah data</h3>";
  for (const [k, label, type] of FIELDS[t]) {
    const l = document.createElement("label");
    l.textContent = label;
    const el = document.createElement(Array.isArray(type) ? "select" : "input");
    if (Array.isArray(type)) type.forEach(([v, n]) => el.add(new Option(n, v)));
    else {
      el.type = type || "text";
      if (type === "number") el.step = "any";
      el.required = !["target_date", "due_date", "note", "end_date"].includes(k);
    }
    el.name = k;
    el.value = row[k] ?? "";
    l.append(el);
    form.append(l);
  }
  form.insertAdjacentHTML(
    "beforeend",
    '<button class="b">Simpan</button><button type="button" class="x" id="close">Tutup</button>',
  );
  $("close").onclick = () => ($("ov").hidden = true);
  $("ov").hidden = false;
}
$("ef").onsubmit = (e) => {
  e.preventDefault();
  const v = Object.fromEntries(new FormData(e.target));
  for (const k in v) if (v[k] === "") v[k] = null;
  if (
    cur.t === "recurring_transactions" &&
    v.next_run_date !== D.rec.find((r) => r.id == cur.id).next_run_date
  )
    v.start_date = v.next_run_date;
  run(async () => {
    await q(db.from(cur.t).update(v).eq("id", cur.id));
    $("ov").hidden = true;
  }, "Perubahan disimpan");
};
document.addEventListener("click", (e) => {
  const { crud: t, id, rm } = e.target.dataset;
  if (!t) return;
  const row = D.tb[t].find((x) => x.id == id);
  if (!rm) return openEdit(t, row);
  if (t === "debts" && D.pay.some((p) => p.debt_id === row.id))
    return say("Batalkan dulu cicilannya di halaman Transaksi.");
  if (confirm("Hapus data ini?")) run(() => q(db.from(t).delete().eq("id", id)), "Data dihapus");
});
document.querySelectorAll(".dt").forEach((el) => (el.value = el.defaultValue = today));
document.addEventListener("click", (e) => {
  const { edit, void: v } = e.target.dataset;
  if (v && confirm("Batalkan transaksi ini? Saldo dan data terkait dikembalikan."))
    run(() => q(db.rpc("batal", { p_id: +v })), "Transaksi dibatalkan");
  if (edit) {
    const t = D.now.find((x) => x.id == edit);
    editId = t.id;
    f.type.value = t.type;
    options();
    for (const k of ["amount", "account_id", "to_account_id", "category_id", "trx_date", "description"]) {
      const el = f[k];
      if (el.options && t[k] && ![...el.options].some((o) => o.value == t[k]))
        el.add(new Option(nm(k === "category_id" ? D.cat : D.acc, t[k]) + " (nonaktif)", t[k]));
      el.value = t[k] ?? "";
    }
    $("editbox").hidden = false;
    $("editbox").scrollIntoView();
  }
});
$("addcat").onsubmit = (e) => {
  e.preventDefault();
  const x = e.target.elements,
    g = x.group_name.value;
  run(async () => {
    await q(
      db
        .from("categories")
        .insert({ name: x.name.value.trim(), group_name: g, kind: g === "pemasukan" ? "income" : "expense" }),
    );
    e.target.reset();
  });
};
$("login").onsubmit = async (e) => {
  e.preventDefault();
  const x = e.target.elements;
  const { data, error } = await db.auth.signInWithPassword({
    email: x.email.value,
    password: x.password.value,
  });
  if (error) return say("Gagal masuk: " + error.message);
  say();
  show(data.session);
};
$("logout").onclick = async () => {
  await db.auth.signOut();
  location.reload();
};
