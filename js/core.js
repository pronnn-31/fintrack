const $ = (i) => document.getElementById(i),
  say = (t) => ($("msg").textContent = t || "");
const rp = (n) => (n < 0 ? "-" : "") + "Rp " + Math.abs(Math.round(n)).toLocaleString("id-ID");
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => "&#" + c.charCodeAt(0) + ";");
const today = new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
const COL = ["#3568e8", "#f39c3d", "#56b35a", "#8b5fd9", "#55c7d3"],
  PLUS = ["income", "savings_withdrawal", "investment_sell", "receivable_receipt", "loan_receive"];
const f = $("add").elements;
let db,
  D = {};
const q = async (x) => {
  const { data, error } = await x;
  if (error) throw error;
  return data;
};
const sum = (a) => a.reduce((s, x) => s + Number(x.amount), 0);
const nm = (l, i) => l.find((x) => x.id === i)?.name ?? "";
const bar = (p, c) => `<div class="bar"><i style="width:${Math.min(100, p)}%;background:${c}"></i></div>`;
const row = (a, b, cls = "", sub = "") =>
  `<div class="row"><div>${esc(a)}<small>${esc(sub)}</small></div><b class="${cls}">${b}</b></div>`;
async function pages(make) {
  let out = [],
    r;
  do {
    r = await q(make().range(out.length, out.length + 999));
    out = out.concat(r);
  } while (r.length);
  return out;
}
const all = (t) => pages(() => db.from(t).select("*").order("id"));
