const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto');
try { for (const l of fs.readFileSync(path.join(__dirname,'.env'),'utf8').split(/\r?\n/)) {
  const m = l.match(/^(\w+)=(.*)$/); if (m) process.env[m[1]] ??= m[2].trim(); } } catch {}
const PUB = path.join(__dirname,'public'), file = n => path.join(__dirname,'data',n+'.json');
const load = n => { try { return JSON.parse(fs.readFileSync(file(n),'utf8')); } catch (e) { if (e.code === 'ENOENT') return []; throw e; } };
const save = (n,v) => fs.writeFileSync(file(n), JSON.stringify(v,null,2));
const SECTORS = require('./data/sectors.json'), DEMO = require('./data/knowledge.json').map(e => [e.q,e.a]);
const TYPES = {'.html':'text/html','.css':'text/css','.js':'text/javascript'};
const sessions = new Map(), hits = new Map(); setInterval(() => hits.clear(), 60000).unref();
const send = (res,code,data,head={}) => { res.writeHead(code,{'Content-Type':'application/json',...head}); res.end(JSON.stringify(data)); };
const body = req => new Promise((ok,no) => { let s=''; req.on('data', c => { s+=c; if (s.length>2e4) { no(new Error('large')); req.destroy(); } });
  req.on('end', () => { try { ok(JSON.parse(s||'{}')); } catch (e) { no(e); } }); });
const str = (v,n) => String(v ?? '').trim().slice(0,n);
const hash = (pw,salt) => crypto.scryptSync(pw,salt,32).toString('hex');
const STOP = 'the is are do does you your how what can for and our with'.split(' ');
const words = t => (t.toLowerCase().match(/\p{L}+/gu)||[]).filter(w => w.length>2 && !STOP.includes(w));

function lookup(text,faqs) {
  const w = words(text);
  const best = faqs.map(([q,a]) => ({a, n: words(q).filter(x => w.includes(x)).length})).sort((x,y) => y.n-x.n)[0];
  return best?.n ? best.a : "I'm not sure about that. Please raise a ticket.";
}
async function answer(text,faqs,info) {
  if (!process.env.ANTHROPIC_API_KEY) return lookup(text,faqs);
  try {
    const r = await fetch('https://api.anthropic.com/v1/messages', { method:'POST',
      headers:{'x-api-key':process.env.ANTHROPIC_API_KEY,'anthropic-version':'2023-06-01','content-type':'application/json'},
      body: JSON.stringify({ model: process.env.MODEL || 'claude-haiku-5-5', max_tokens:500,
        system:`You are a polite support agent. ${info} Answer only from these FAQs; otherwise suggest raising a ticket. ${JSON.stringify(faqs)}`,
        messages:[{role:'user',content:text}] }) });
    const d = await r.json();
    return d.content.filter(b => b.type==='text').map(b => b.text).join('\n') || lookup(text,faqs);
  } catch { return lookup(text,faqs); }
}
const profile = u => ({id:u.id, email:u.email, business:u.business, sector:u.sector, hours:u.hours, faqs:u.faqs});
function login(res,u) {
  const t = crypto.randomBytes(24).toString('hex'); sessions.set(t,u.id);
  send(res,200,{ok:true},{'Set-Cookie':`sid=${t}; HttpOnly; SameSite=Strict; Path=/; Max-Age=86400`});
}

http.createServer(async (req,res) => {
  try {
    const url = new URL(req.url,'http://x'), p = url.pathname, m = req.method;
    if (!p.startsWith('/api/')) {
      const f = path.join(PUB, p==='/' ? 'index.html' : p), type = TYPES[path.extname(f)];
      if (!f.startsWith(PUB+path.sep) || !type || !fs.existsSync(f)) return send(res,404,{error:'Not found'});
      res.writeHead(200,{'Content-Type':type+'; charset=utf-8'}); return res.end(fs.readFileSync(f));
    }
    const sid = /(?:^|; )sid=(\w+)/.exec(req.headers.cookie||'')?.[1];
    const users = () => load('users'), me = users().find(u => u.id === sessions.get(sid));
    if (p==='/api/sectors') return send(res,200,Object.keys(SECTORS));
    if (p==='/api/me') return me ? send(res,200,profile(me)) : send(res,401,{error:'Log in first.'});
    if (p==='/api/tickets' && m==='GET') return me ? send(res,200,load('tickets').filter(t => t.owner===me.id)) : send(res,401,{error:'Log in first.'});
    if (m!=='POST') return send(res,404,{error:'Not found'});
    const ip = req.socket.remoteAddress, n = (hits.get(ip)||0)+1; hits.set(ip,n);
    if (n>30) return send(res,429,{error:'Too many requests. Try again in a minute.'});
    const b = await body(req), email = str(b.email,120).toLowerCase(), pw = String(b.password||'');

    if (p==='/api/signup') {
      const list = users(), business = str(b.business,80);
      if (!business || !email.includes('@') || pw.length<8 || !Object.hasOwn(SECTORS,b.sector)) return send(res,400,{error:'Fill every field. Password needs 8 characters.'});
      if (list.some(u => u.email===email)) return send(res,400,{error:'This email already has an account.'});
      const salt = crypto.randomBytes(16).toString('hex');
      const u = {id:crypto.randomUUID(), email, business, sector:b.sector, hours:'Monday to Saturday, 9 am to 6 pm', salt, pass:hash(pw,salt), faqs:SECTORS[b.sector]};
      save('users',[...list,u]); return login(res,u);
    }
    if (p==='/api/login') {
      const u = users().find(x => x.email===email);
      return u && hash(pw,u.salt)===u.pass ? login(res,u) : send(res,401,{error:'Wrong email or password.'});
    }
    if (p==='/api/logout') { sessions.delete(sid); return send(res,200,{ok:true}); }
    const shop = users().find(u => u.id===b.shop) || me;
    if (p==='/api/chat') {
      const msg = str(b.message,500); if (!msg) return send(res,400,{error:'Type a question.'});
      const faqs = shop ? [...shop.faqs, ['What are your business hours?',shop.hours]] : DEMO;
      return send(res,200,{reply: await answer(msg,faqs, shop ? `Business: ${shop.business}, sector: ${shop.sector}.` : '')});
    }
    if (p==='/api/ticket') {
      const t = {id:Date.now(), owner:shop?.id||null, name:str(b.name,80), email, message:str(b.message,2000), status:'Open'};
      if (!t.name || !email.includes('@') || !t.message) return send(res,400,{error:'Fill in name, email and message.'});
      save('tickets',[...load('tickets'),t]); return send(res,201,{id:t.id});
    }
    if (!me) return send(res,401,{error:'Log in first.'});
    if (p==='/api/settings') {
      if (!str(b.business,80) || !Object.hasOwn(SECTORS,b.sector)) return send(res,400,{error:'Enter a business name and sector.'});
      const faqs = str(b.faqs,8000).split('\n').map(l => l.split('|').map(s => s.trim())).filter(x => x[0] && x[1]).map(x => [x[0],x[1]]);
      save('users', users().map(u => u.id===me.id ? {...u, business:str(b.business,80), sector:b.sector, hours:str(b.hours,120), faqs} : u));
      return send(res,200,{ok:true});
    }
    if (p==='/api/close') {
      save('tickets', load('tickets').map(t => t.id===b.id && t.owner===me.id ? {...t,status:'Closed'} : t));
      return send(res,200,{ok:true});
    }
    send(res,404,{error:'Not found'});
  } catch (e) { console.error(e); send(res,400,{error:'Something went wrong. Try again.'}); }
}).listen(process.env.PORT||3000, () => console.log('DeskMate running at http://localhost:'+(process.env.PORT||3000)));

require('child_process').exec('start http://localhost:3000');
