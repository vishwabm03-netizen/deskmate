const $ = s => document.querySelector(s);
const here = location.pathname.slice(1).replace('.html','') || 'index';
const shop = new URLSearchParams(location.search).get('b');
async function api(url,data) {
  try { const r = await fetch(url, data && {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
    const d = await r.json(); return r.ok ? d : {error:d.error}; }
  catch { return {error:'Cannot reach the server. Check that it is running.'}; }
}
const el = (tag,text,cls='') => { const e = document.createElement(tag); e.textContent = text; e.className = cls; return e; };
const onSubmit = (id,fn) => $(id)?.addEventListener('submit', e => { e.preventDefault(); fn(Object.fromEntries(new FormData(e.target)), e.target); });
const status = t => $('#status').textContent = t;

(async () => {
  const me = await api('/api/me'), user = me.error ? null : me;
  if (!user && ['dashboard','settings'].includes(here)) return location.replace('/login.html');
  const links = [['index','DeskMate'],['sectors','Sectors'],['pricing','Pricing'],['about','About'],
    ...(user ? [['dashboard','Dashboard'],['settings','Settings']] : [['chat','Demo'],['login','Log in'],['signup','Sign up']])];
  const nav = el('nav','');
  for (const [p,n] of links) { const a = el('a',n); a.href = `/${p}.html`; if (p===here) a.setAttribute('aria-current','page'); nav.append(a); }
  if (user) { const out = el('button','Log out'); out.onclick = async () => { await api('/api/logout',{}); location.href = '/'; }; nav.append(out); }
  document.body.prepend(nav);

  document.querySelectorAll('select[name=sector]').forEach(async s => {
    for (const n of await api('/api/sectors')) s.add(new Option(n));
    if (user) s.value = user.sector; });
  if (here==='sectors') for (const n of await api('/api/sectors')) { const a = el('a',n,'box'); a.href = '/signup.html'; $('#list').append(a); }

  onSubmit('#signup', async d => { const r = await api('/api/signup',d); r.error ? status(r.error) : location.href = '/dashboard.html'; });
  onSubmit('#login', async d => { const r = await api('/api/login',d); r.error ? status(r.error) : location.href = '/dashboard.html'; });
  onSubmit('#chat', async (d,f) => { if (!d.q.trim()) return; f.reset(); $('#log').append(el('div',d.q,'msg me'));
    const wait = el('div','Typing…','msg'); $('#log').append(wait);
    const r = await api('/api/chat',{message:d.q,shop}); wait.textContent = r.reply || r.error; });
  onSubmit('#ticket', async (d,f) => { const r = await api('/api/ticket',{...d,shop}); status(r.error || `Ticket ${r.id} raised.`); if (!r.error) f.reset(); });
  if (shop) document.querySelectorAll('a.ticket').forEach(a => a.href += '?b='+encodeURIComponent(shop));

  if (here==='settings') {
    const f = $('#settings'); f.business.value = user.business; f.hours.value = user.hours; f.faqs.value = user.faqs.map(x => x.join(' | ')).join('\n');
    onSubmit('#settings', async d => { const r = await api('/api/settings',d); status(r.error || 'Settings saved.'); });
  }
  if (here==='dashboard') {
    const tickets = await api('/api/tickets'), open = tickets.filter(t => t.status==='Open').length;
    $('h1').textContent = user.business;
    $('#stats').append(el('div',`Open tickets: ${open}`,'box'), el('div',`Closed: ${tickets.length-open}`,'box'), el('div',`Sector: ${user.sector}`,'box'));
    const link = $('#share'); link.href = `/chat.html?b=${user.id}`; link.textContent = location.origin + link.getAttribute('href');
    if (!tickets.length) $('#list').append(el('p','No tickets yet. Open your chat link and raise a test ticket.'));
    for (const t of tickets.reverse()) {
      const c = el('div','','box'); c.append(el('strong',`${t.name} (${t.email}): ${t.status}`), el('p',t.message));
      if (t.status==='Open') { const b = el('button','Close ticket'); b.onclick = async () => { await api('/api/close',{id:t.id}); location.reload(); }; c.append(b); }
      $('#list').append(c);
    }
  }
})();
