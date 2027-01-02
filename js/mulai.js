if (!window.CONFIG || CONFIG.url.includes("XXXX")) say("Isi url dan key di file config.js dulu.");
else {
  db = supabase.createClient(CONFIG.url, CONFIG.key);
  db.auth.getSession().then(({ data }) => show(data.session));
}
