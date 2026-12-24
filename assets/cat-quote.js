/* MyDriveShield category quote flow.
   One question per screen; ends in card payment, with an automatic
   locked-price (pay link) fallback when payment can't be started.
   Data comes from window.CATQ, written per page by tools/build-category-pages.py.
   Prices are the retail prices from the Integrity PDS documents (incl. GST). */
(function(){
'use strict';

/* Phones: size the page photo so hero + photo fill the first screen exactly (08/12/2026) */
(function(){
  function fit(){
    var h=document.querySelector('.page-hero'), img=document.querySelector('.doc>picture img');
    if(!h||!img) return;
    if(innerWidth>820){ img.style.height=''; img.style.display=''; return; }
    var hd=document.querySelector('header'), top=hd?hd.offsetHeight:64;
    var room=innerHeight-top-h.offsetHeight-52;
    if(room<90){ img.style.display='none'; return; }
    img.style.display=''; img.style.height=Math.min(room,260)+'px';
  }
  fit(); addEventListener('resize',fit); addEventListener('load',fit);
})();
var D = window.CATQ; if(!D) return;

var CFG = {
  PK: 'pk_live_51Tm4jMDGdlEAcSBwrosEcx9f5IYiW04BtT5TT2zmnp5klHlMtDxhBi1EgLfT0H9V2IGxHqPctQ0fljQ3tPdaMXDA008FZ69ZuB',
  INTENT: 'https://layden.app.n8n.cloud/webhook/driveshield-create-intent',
  LEAD:   'https://layden.app.n8n.cloud/webhook/driveshield-partner-lead'
};
var NOW = new Date().getFullYear();
var S = { band: D.bands ? null : 'one', year: null, km: null, level: null, term: D.defTerm, mode: 'pay',
          who: {}, asset: {}, hist: [] };
var stripe = null, elements = null, payEl = null, payReady = false;

/* Staff and partner portal (?staff=1, signed in at /staff/): build the quote here, then email the customer a pay link.
   Pay links (?q=...) reopen this checkout at the payment step with the saved quote and price (n8n checks both). */
var STAFF_API = 'https://layden.app.n8n.cloud/webhook/driveshield-staff';
var STAFF = (function(){
  if(!/[?&]staff=1\b/.test(location.search)) return null;
  try{ var s = JSON.parse(localStorage.getItem('mds_staff') || 'null'); if(s && s.sid && s.exp > Date.now()) return s; }catch(e){}
  return null;
})();
if(/[?&]staff=1\b/.test(location.search) && !STAFF){ location.replace('/staff/'); return; }
var LINKQ = (location.search.match(/[?&]q=([A-Za-z0-9_-]{16,64})/) || [])[1] || '';
S.link = null;

function startText(iso, add){ var d = new Date(iso + 'T00:00:00'); d.setDate(d.getDate() + add); return ('0' + d.getDate()).slice(-2) + '/' + ('0' + (d.getMonth() + 1)).slice(-2) + '/' + d.getFullYear(); }
function money(n){ return '$' + n.toLocaleString('en-AU'); }
/* Klarna Pay in 4 message for prices up to A$2,000 (Klarna's Pay in 4 limit). */
function klarnaMsg(total){
  if(!(total > 0 && total <= 2000)) return '';
  var part = (Math.round(total * 100) / 4 / 100).toLocaleString('en-AU', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return '<p class="bnpl-msg"><span class="bnpl-badge">Klarna</span> <span>Or 4 interest-free payments of <b>$' + part + '</b>, every 2 weeks. Choose Klarna at checkout. Subject to Klarna approval; fees may apply. <a href="https://www.klarna.com/au/payments/pay-in-4/" target="_blank" rel="noopener">How it works</a></span></p>';
}
function track(ev, p){ if(window.gtag) try{ gtag('event', ev, p || {}); }catch(e){} }
function esc(t){ var d = document.createElement('div'); d.textContent = t == null ? '' : String(t); return d.innerHTML; }

/* ---- screens ---- */
function screens(){
  var s = [];
  if(D.bands) s.push('band');
  s.push('year');
  if(D.km) s.push('km');
  s.push('level','term','price','who','asset','finish');
  return s;
}
var SCR = screens();

// Integrity's system (Aspire) sells a level one year and 10% of the reading past its published limit, and takes an application beyond that.
// Tested in Aspire 23/12/2026. To go back to the published limits set these to 0 and 1.
var AGE_OVER = 1, KM_OVER = 1.1;
function age(){ return S.year === null ? null : NOW - S.year; }
function levelOk(i){
  var L = D.levels[i];
  if(L.maxAge != null && (S.year === null || age() > L.maxAge + AGE_OVER)) return false;
  if(L.maxKm != null && D.km && (S.km === null || S.km > Math.round(L.maxKm * KM_OVER))) return false;
  return true;
}
function overPublished(i){ var L = D.levels[i]; return (L.maxAge != null && age() > L.maxAge) || (L.maxKm != null && D.km && S.km > L.maxKm); }
// Just past what Aspire sells (one more year, 10% more on the reading). Only then do we mention the next level up, by email.
var NEAR_AGE = 1, NEAR_KM = 1.1;
function nearLimit(i){
  var L = D.levels[i];
  if(!L || levelOk(i)) return false;
  return (L.maxAge == null || age() <= L.maxAge + AGE_OVER + NEAR_AGE) && (L.maxKm == null || !D.km || S.km <= Math.round(L.maxKm * KM_OVER * NEAR_KM));
}
function higherNote(up, top){
  if(STAFF || !nearLimit(up)) return;
  var U = 'Level ' + D.levels[up].n, T = top === null ? '' : 'Level ' + D.levels[top].n;
  var what = S.year + ' ' + D.noun + (D.km ? ', ' + S.km.toLocaleString('en-AU') + ' ' + D.kmUnit : '');
  var txt = 'Vehicle: ' + what + '\nMake and model:\n\nWhy I would like ' + D.product + ' ' + U + ':\n\n\nMy name and phone number:\n\n\nI understand ' + (T ? U + ' costs more than ' + T + ', and that ' : '') + 'Integrity may say no.';
  h('<p class="cq-note cq-higher">' + (T ? '<b>You can buy ' + T + ' now.</b> ' : '') + 'Your ' + esc(D.noun) + ' is just outside ' + U + '. Integrity may consider it, but ' + (T ? U + ' costs more than ' + T + ' and ' : '') + 'approval isn\u2019t certain. If you\u2019d still like us to ask, email <a href="mailto:quotes@mydriveshield.com.au?subject=' + encodeURIComponent(U + ' request: ' + what) + '&amp;body=' + encodeURIComponent(txt) + '">quotes@mydriveshield.com.au</a> and tell us why.</p>');
  body.querySelector('.cq-higher a').addEventListener('click', function(){ track('higher_level_email', { category: D.key, level: D.levels[up].n }); });
}
function overNote(i){ var L = D.levels[i], x = []; if(L.maxAge != null) x.push(L.maxAge + ' years'); if(L.maxKm != null && D.km) x.push(L.maxKm.toLocaleString('en-AU') + ' ' + D.kmUnit);
  return 'Just over the limit printed in the PDS (' + x.join(', ') + '). Integrity\u2019s system still accepts it, and we check before lodging.'; }
function anyLevelOk(){ for(var i = 0; i < D.levels.length; i++) if(levelOk(i)) return true; return false; }
function price(){
  if(S.link) return S.link.total;
  if(S.level === null || S.band === null) return null;
  return D.price[S.band][S.level][S.term];
}
function productLabel(){
  var b = D.bands ? D.bands.filter(function(x){ return x.k === S.band; })[0] : null;
  return D.product + (b && b.inName ? ' ' + b.inName : '') + ' Level ' + D.levels[S.level].n + ', ' + D.months[S.term] + ' months' + (b && !b.inName ? ' (' + b.label + ')' : '');
}

/* ---- overlay shell ---- */
var ov, body, prog, bar, barAmt;
function build(){
  ov = document.createElement('div');
  ov.className = 'cq-overlay'; ov.setAttribute('role','dialog'); ov.setAttribute('aria-label', D.name + ' quote');
  ov.innerHTML =
    '<div class="cq-top"><button type="button" id="cq-back" aria-label="Back"><svg width="20" height="20" viewBox="0 0 24 24" fill="none"><path d="M15 5l-7 7 7 7" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg></button>' +
    '<span class="cq-title">' + esc((STAFF ? (STAFF.type === 'partner' ? 'Partner' : 'Staff') + ' quote: ' : '') + D.name) + '</span>' +
    '<button type="button" id="cq-close" aria-label="Close"><svg width="19" height="19" viewBox="0 0 24 24" fill="none"><path d="M5 5l14 14M19 5L5 19" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg></button></div>' +
    '<div class="cq-prog"><i id="cq-progi"></i></div>' +
    '<div class="cq-body" id="cq-body"><div class="cq-wrap" id="cq-wrap"></div></div>' +
    '<div class="cq-bar" id="cq-bar"><div><small>Your price, incl. GST</small><b id="cq-bar-amt"></b></div><small id="cq-bar-sub"></small></div>';
  document.body.appendChild(ov);
  body = document.getElementById('cq-wrap'); prog = document.getElementById('cq-progi');
  bar = document.getElementById('cq-bar'); barAmt = document.getElementById('cq-bar-amt');
  document.getElementById('cq-close').addEventListener('click', close);
  document.getElementById('cq-back').addEventListener('click', back);
}
function open(){
  if(!ov) build();
  ov.classList.add('on'); document.body.classList.add('cq-lock');
  if(!S.hist.length) S.hist = [SCR[0]];
  show(S.hist[S.hist.length - 1]);
  track('cat_quote_open', { category: D.key });
}
function close(){ ov.classList.remove('on'); document.body.classList.remove('cq-lock'); }
function go(id){ S.hist.push(id); show(id); }
function back(){
  if(partBack && partBack()) return;
  if(S.hist.length <= 1){ close(); return; }
  S.hist.pop(); show(S.hist[S.hist.length - 1]);
}
var partBack = null;
function show(id){
  partBack = null;
  var i = SCR.indexOf(id);
  prog.style.width = Math.round(((i < 0 ? SCR.length : i) + 1) / SCR.length * 100) + '%';
  var p = price();
  bar.classList.toggle('on', p !== null && (id === 'level' || id === 'term' || id === 'who' || id === 'asset'));
  if(p !== null) barAmt.textContent = money(p);
  document.getElementById('cq-bar-sub').textContent = S.level !== null ? 'Level ' + D.levels[S.level].n + ' · ' + D.months[S.term] + ' months' : '';
  body.innerHTML = '';
  R[id]();
  document.getElementById('cq-body').scrollTop = 0;
  track('cat_quote_screen', { screen: D.key + '_' + id });
}

/* ---- render helpers ---- */
function h(html){ var d = document.createElement('div'); d.innerHTML = html; while(d.firstChild) body.appendChild(d.firstChild); }
function q(t, help){ h('<h2 class="cq-q">' + t + '</h2>' + (help ? '<p class="cq-help">' + help + '</p>' : '<p class="cq-help"></p>')); }
function opt(html, cls, fn){
  var b = document.createElement('button'); b.type = 'button'; b.className = 'cq-opt' + (cls ? ' ' + cls : '');
  b.innerHTML = html; if(fn) b.addEventListener('click', fn); return b;
}
function err(t){ var e = body.querySelector('.cq-err'); if(!e) return; e.style.display = t ? 'block' : 'none'; e.textContent = t || ''; if(t){ try{ e.scrollIntoView({ block: 'center', behavior: 'smooth' }); }catch(x){} } }

/* ---- screens ---- */
var R = {};

R.band = function(){
  q(D.bandQ);
  var g = document.createElement('div'); g.className = 'cq-opts';
  D.bands.forEach(function(b){
    g.appendChild(opt('<b>' + esc(b.label) + '</b>' + (b.help ? '<span>' + esc(b.help) + '</span>' : ''), S.band === b.k ? 'sel' : '', function(){
      S.band = b.k; go('year');
    }));
  });
  body.appendChild(g);
};

R.year = function(){
  q('What year was ' + (D.art || 'the ' + D.noun) + ' made?', 'It’s on the registration papers' + (D.yearHelp ? ' ' + D.yearHelp : '.'));
  var g = document.createElement('div'); g.className = 'cq-chips';
  for(var y = NOW; y >= NOW - 20; y--) (function(y){
    var c = document.createElement('button'); c.type = 'button'; c.className = 'cq-chip' + (S.year === y ? ' sel' : '');
    c.textContent = y;
    c.addEventListener('click', function(){ S.year = y; afterYear(); });
    g.appendChild(c);
  })(y);
  body.appendChild(g);
  h('<p class="cq-help" style="margin-top:14px">Older than ' + (NOW - 20) + '? Type the exact year.</p>' +
    '<input class="cq-in" id="cq-yr" type="text" inputmode="numeric" maxlength="4" placeholder="e.g. 1998" value="' + (S.year !== null && S.year < NOW - 20 ? S.year : '') + '">' +
    '<div class="cq-err"></div><button class="cq-next" id="cq-yr-go">Continue →</button>');
  var yin = document.getElementById('cq-yr');
  function yrGo(){
    var v = parseInt(yin.value, 10);
    if(isNaN(v) || String(yin.value).length !== 4 || v < 1950 || v > NOW){ err('Please type a four-digit year between 1950 and ' + NOW + '.'); return; }
    S.year = v; afterYear();
  }
  document.getElementById('cq-yr-go').addEventListener('click', yrGo);
  yin.addEventListener('keydown', function(e){ if(e.key === 'Enter') yrGo(); });
};
function afterYear(){ go(D.km ? 'km' : 'level'); }

R.km = function(){
  q(D.kmQ, D.kmHelp);
  h('<input class="cq-in" id="cq-km" type="number" inputmode="numeric" min="0" max="' + D.kmMax + '" placeholder="' + esc(D.kmPh) + '" value="' + (S.km === null ? '' : S.km) + '">' +
    '<div class="cq-err"></div><button class="cq-next" id="cq-km-go">Continue →</button>');
  var input = document.getElementById('cq-km');
  input.focus();
  function goOn(){
    var v = parseInt(input.value, 10);
    if(isNaN(v) || v < 0 || v > D.kmMax){ err('Please enter a number between 0 and ' + D.kmMax.toLocaleString('en-AU') + '.'); return; }
    S.km = v; go('level');
  }
  document.getElementById('cq-km-go').addEventListener('click', goOn);
  input.addEventListener('keydown', function(e){ if(e.key === 'Enter') goOn(); });
};

R.level = function(){
  if(!anyLevelOk()){ renderOverLimit(); return; }
  q('Pick your cover level', 'The level sets the most Integrity can pay for one claim. Tap one to see prices.');
  var g = document.createElement('div'); g.className = 'cq-opts';
  var okIdx = [];
  D.levels.forEach(function(L, i){ if(levelOk(i)) okIdx.push(i); });
  okIdx.forEach(function(i){
    var L = D.levels[i], from = Math.min.apply(null, D.price[S.band][i]);
    var tag = okIdx.length > 1 ? (i === okIdx[0] ? 'Lowest price' : (i === okIdx[okIdx.length - 1] ? 'Highest claim limit' : '')) : '';
    var html = '<span class="cq-price">From ' + money(from) + '</span><b>Level ' + L.n + (tag ? ' · ' + tag : '') + '</b>' +
               '<span>' + esc(L.cap) + ', most payable per claim</span>' +
               '<span>' + esc(overPublished(i) ? overNote(i) : L.who) + '</span>';
    g.appendChild(opt(html, S.level === i ? 'sel' : '', function(){ S.level = i; go('term'); }));
  });
  body.appendChild(g);
  h('<p class="cq-note">Every level is the same warranty; the claim limit, who qualifies and the price change. Full part-by-part limits are on this page and in the <a href="' + D.pds + '" target="_blank" rel="noopener">PDS</a>.</p>');
  higherNote(okIdx[okIdx.length - 1] + 1, okIdx[okIdx.length - 1]);
};

function renderOverLimit(){
  q('We can\u2019t offer this warranty for your ' + D.noun, 'Based on your answers, it is outside the age' + (D.km ? ' or ' + D.kmWord : '') + ' limits for every level.');
  h('<div class="cq-opts"></div>');
  body.querySelector('.cq-opts').appendChild(opt('<b>Change my answers</b><span>Go back and check the year' + (D.km ? ' and ' + D.kmWord : '') + '.</span>', '', back));
  higherNote(0, null);
}

R.term = function(){
  q('How long do you want cover for?', 'The price is the full retail price from the PDS, including GST.');
  var g = document.createElement('div'); g.className = 'cq-opts';
  D.months.forEach(function(m, t){
    var p = D.price[S.band][S.level][t];
    g.appendChild(opt('<span class="cq-price">' + money(p) + '</span><b>' + m + ' months</b>', S.term === t ? 'sel' : '', function(){
      S.term = t; go('price');
    }));
  });
  body.appendChild(g);
};

R.price = function(){
  var p = price();
  q('Your price: ' + money(p), 'Total for the full term, including GST. This is the price in the PDS, not an estimate.');
  h('<div class="cq-sum">' +
    '<div class="row"><span>' + esc(D.name) + '</span><span>Level ' + D.levels[S.level].n + '</span></div>' +
    '<div class="row"><span>Most payable per claim</span><span>' + esc(D.levels[S.level].cap) + '</span></div>' +
    '<div class="row"><span>Term</span><span>' + D.months[S.term] + ' months</span></div>' +
    bandRow() +
    '<div class="row"><span>' + esc(cap1(D.noun)) + '</span><span>' + S.year + (S.km !== null ? ' · ' + S.km.toLocaleString('en-AU') + ' ' + D.kmUnit : '') + '</span></div>' +
    '<div class="row tot"><span>Total, incl. GST</span><span>' + money(p) + '</span></div></div>' +
    klarnaMsg(p) +
    '<p class="cq-svc"><b>Servicing:</b> ' + esc(serviceText()) + ' Keep every invoice. A late service can make the warranty inactive, and servicing is at your cost.</p>' +
    (STAFF ? '<button class="cq-next" id="cq-staffgo">Continue: customer details →</button>' :
    '<button class="cq-next" id="cq-paygo">Buy now, pay by card →</button>' +
    '<button class="cq-alt" id="cq-leadgo">Or lock this price in and we’ll call you back</button>') +
    '<p class="cq-note">This is not insurance. It is a discretionary risk product issued by Integrity Car Care (AFSL 247069); Integrity must decide each claim fairly and on its merits, and AFCA can review a decision you disagree with. Cover starts when Integrity issues your warranty schedule, or the day after any manufacturer\'s or dealer warranty ends. If your ' + esc(D.noun) + ' can’t be accepted, you get a full refund. 30-day cooling off. Read the <a href="' + D.pds + '" target="_blank" rel="noopener">' + esc(D.pdsName) + '</a> before you buy.</p>');
  if(STAFF){ document.getElementById('cq-staffgo').addEventListener('click', function(){ S.mode = 'staff'; go('who'); }); return; }
  document.getElementById('cq-paygo').addEventListener('click', function(){ S.mode = 'pay'; go('who'); });
  document.getElementById('cq-leadgo').addEventListener('click', function(){ S.mode = 'lead'; go('who'); });
};
function bandRow(){
  if(!D.bands) return '';
  var b = D.bands.filter(function(x){ return x.k === S.band; })[0];
  return '<div class="row"><span>' + esc(D.bandRowLabel) + '</span><span>' + esc(b.label) + '</span></div>';
}
function serviceText(){
  var n = D.levels[S.level].n;
  var t = {
    caravan: 'every 12 months by a qualified caravan service agent.',
    motorhome: 'every 6 months or 10,000 km, whichever comes first, by a licensed mechanical workshop.',
    marine: n <= 2 ? 'every 6 months or 50 hours, whichever comes first, by a qualified vessel service agent.' : 'every 12 months or 100 hours, whichever comes first, by a qualified vessel service agent.',
    jetski: n === 4 ? 'to the manufacturer\'s schedule, by a qualified jet ski service agent.' : 'every 6 or 12 months (or 15 to 50 hours) depending on the engine type and age, by a qualified jet ski service agent. The PDS sets out the exact schedule.',
    motorbike: n <= 2 ? 'every 6 months or 6,000 km, whichever comes first, by a licensed mechanical workshop.' : 'to the manufacturer\'s schedule, by a licensed mechanical workshop.',
    machinery: 'as the manufacturer directs, by a licensed mechanical workshop.',
    truck: 'as the manufacturer directs, by a licensed mechanical workshop.'
  }[D.key];
  return t ? cap1(t) : 'as set out in the PDS.';
}
function cap1(s){ return s.charAt(0).toUpperCase() + s.slice(1); }

R.who = function(){
  if(STAFF) q('Customer details', 'The quote and secure pay link are emailed to the customer.'); else q('Where do we send the warranty?', S.mode === 'pay' ? 'Your schedule and certificate are emailed after payment.' : 'We’ll call you back within one business day.');
  h('<div class="cq-2col"><div class="cq-field"><label for="cq-first">First name</label><input id="cq-first" autocomplete="given-name" value="' + esc(S.who.first || '') + '"></div>' +
    '<div class="cq-field"><label for="cq-last">Last name</label><input id="cq-last" autocomplete="family-name" value="' + esc(S.who.last || '') + '"></div></div>' +
    '<div class="cq-field"><label for="cq-email">Email</label><input id="cq-email" type="email" autocomplete="email" inputmode="email" value="' + esc(S.who.email || '') + '"></div>' +
    '<div class="cq-field"><label for="cq-phone">Mobile</label><input id="cq-phone" type="tel" autocomplete="tel" inputmode="tel" placeholder="04XX XXX XXX" value="' + esc(S.who.phone || '') + '"></div>' +
    '<input id="cq-web" tabindex="-1" autocomplete="off" style="position:absolute;left:-9999px" aria-hidden="true">' +
    '<div class="cq-err"></div><button class="cq-next" id="cq-who-go">Continue →</button>');
  document.getElementById('cq-who-go').addEventListener('click', function(){
    var v = function(id){ return (document.getElementById(id).value || '').trim(); };
    var w = { first: v('cq-first'), last: v('cq-last'), email: v('cq-email'), phone: v('cq-phone'), hp: v('cq-web') };
    if(!w.first || !w.last){ err('Please enter your first and last name.'); return; }
    if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(w.email)){ err('Please enter a valid email address.'); return; }
    if(!/^(\+?61|0)[2-9]\d{8}$/.test(w.phone.replace(/[\s\-()]/g, ''))){ err('Please enter a valid Australian phone number.'); return; }
    S.who = w; go('asset');
  });
};

R.asset = function(){
  q('About the ' + D.noun, 'We use this to prepare your warranty with Integrity.');
  var mk = S.asset.make || '', known = (D.makes || []).indexOf(mk) >= 0, other = !!mk && !known;
  var makeHtml = (D.makes && D.makes.length)
    ? '<select id="cq-make-sel"><option value="">Select make</option>' + D.makes.map(function(m){ return '<option' + (m === mk ? ' selected' : '') + '>' + esc(m) + '</option>'; }).join('') +
      '<option value="__other"' + (other ? ' selected' : '') + '>Other (type it in)</option></select>' +
      '<input id="cq-make" placeholder="Type the make" value="' + esc(other ? mk : '') + '" style="margin-top:8px;' + (other ? '' : 'display:none') + '">'
    : '<input id="cq-make" placeholder="' + esc(D.makePh) + '" value="' + esc(mk) + '">';
  h('<div data-p="0"><div class="cq-2col"><div class="cq-field"><label for="' + (D.makes && D.makes.length ? 'cq-make-sel' : 'cq-make') + '">Make</label>' + makeHtml + '</div>' +
    '<div class="cq-field"><label for="cq-model">Model</label><input id="cq-model" placeholder="' + esc(D.modelPh) + '" value="' + esc(S.asset.model || '') + '"></div></div>' +
    '<div class="cq-field"><label for="cq-ident">' + esc(D.idLabel) + '</label><input id="cq-ident" value="' + esc(S.asset.ident || '') + '"><p class="cq-note" style="margin-top:6px">' + esc(D.idHelp || '') + '</p></div></div><div data-p="1">' +
    (D.business ? '<div class="cq-2col"><div class="cq-field"><label for="cq-company">Company name <small>(if a business owns it)</small></label><input id="cq-company" autocomplete="organization" value="' + esc(S.asset.company || '') + '"></div>' +
      '<div class="cq-field"><label for="cq-abn">ABN <small>(optional)</small></label><input id="cq-abn" inputmode="numeric" maxlength="14" value="' + esc(S.asset.abn || '') + '"></div></div>' : '') +
    '<div class="cq-field"><label for="cq-street">Your street address</label><input id="cq-street" autocomplete="address-line1" value="' + esc(S.asset.street || '') + '"></div>' +
    '<div class="cq-2col"><div class="cq-field"><label for="cq-suburb">Suburb</label><input id="cq-suburb" autocomplete="address-level2" placeholder="Start typing, then pick from the list" value="' + esc(S.asset.suburb || '') + '"></div>' +
    '<div class="cq-field"><label for="cq-state">State</label><select id="cq-state"><option value="">Select state</option><option>VIC</option><option>NSW</option><option>QLD</option><option>WA</option><option>SA</option><option>TAS</option><option>ACT</option><option>NT</option></select></div></div>' +
    '<div class="cq-field"><label for="cq-pc">Postcode</label><input id="cq-pc" inputmode="numeric" autocomplete="postal-code" maxlength="4" value="' + esc(S.asset.postcode || '') + '"></div>' +
    '</div><div data-p="2"><div class="cq-field"><label>Is the ' + esc(D.noun) + ' still covered by a manufacturer\'s or dealer warranty?</label><div class="cq-radios">' +
      [['yes','Yes'],['no','No, it has ended'],['unsure','Not sure']].map(function(o){ return '<label><input type="radio" name="cq-ew" value="' + o[0] + '"' + (S.asset.ew === o[0] ? ' checked' : '') + '> ' + o[1] + '</label>'; }).join('') + '</div>' +
      '<div id="cq-ew-wrap" style="margin-top:10px;' + (S.asset.ew === 'yes' ? '' : 'display:none') + '"><label for="cq-ew-end">When does that warranty end?</label><input type="date" id="cq-ew-end" value="' + esc(S.asset.ewEnd || '') + '"></div>' +
      '<p class="cq-note" id="cq-ew-note" style="margin-top:6px;' + (S.asset.ew === 'yes' ? '' : 'display:none') + '">Two warranties can\'t run at the same time, so your Integrity cover starts the day after it ends. The term counts from that day.</p></div>' +
    (D.seaworthy && !STAFF ? '<label class="cq-tick"><input type="checkbox" id="cq-sea"> The ' + esc(D.noun) + ' is seaworthy and in working order (a PDS condition of cover).</label>' : '') +
    '</div><div class="cq-err"></div><button class="cq-next" id="cq-asset-go">Continue →</button>');
  /* Three short screens instead of one long form (19/12/2026): the thing, where it is kept, existing warranty. */
  var part = 0;
  var PARTS = [
    { q: 'About the ' + D.noun, help: 'We use this to prepare your warranty with Integrity.' },
    { q: 'Where is the ' + D.noun + ' kept?', help: 'Your street address. Your schedule and certificate are issued to it.' },
    { q: 'Is it still under warranty?', help: 'A manufacturer\'s or dealer warranty that has not ended yet.' }
  ];
  function showPart(){
    var parts = body.querySelectorAll('[data-p]');
    for(var i = 0; i < parts.length; i++) parts[i].style.display = (+parts[i].getAttribute('data-p') === part) ? '' : 'none';
    body.querySelector('.cq-q').textContent = PARTS[part].q; body.querySelector('.cq-help').textContent = PARTS[part].help;
    var dupe = body.querySelector('[data-p="2"] .cq-field > label'); if(dupe) dupe.style.display = 'none'; /* the screen title already asks it */
    err(''); document.getElementById('cq-body').scrollTop = 0;
    track('cat_quote_screen', { screen: D.key + '_asset_' + part });
  }
  partBack = function(){ if(part > 0){ part--; showPart(); return true; } return false; };
  showPart();
  if(S.asset.state) document.getElementById('cq-state').value = S.asset.state;
  addrSuggest();
  var ewr = document.querySelectorAll('input[name="cq-ew"]');
  for(var ei = 0; ei < ewr.length; ei++) ewr[ei].addEventListener('change', function(e){ var y = e.target.value === 'yes'; document.getElementById('cq-ew-wrap').style.display = y ? '' : 'none'; document.getElementById('cq-ew-note').style.display = y ? '' : 'none'; });
  var msel = document.getElementById('cq-make-sel');
  if(msel) msel.addEventListener('change', function(){ var o = msel.value === '__other', inp = document.getElementById('cq-make'); inp.style.display = o ? '' : 'none'; if(o) inp.focus(); });
  document.getElementById('cq-asset-go').addEventListener('click', function(){
    var v = function(id){ return (document.getElementById(id).value || '').trim(); };
    var ms = document.getElementById('cq-make-sel'); var a = { make: ms && ms.value !== '__other' ? ms.value : v('cq-make'), model: v('cq-model'), ident: v('cq-ident'), street: v('cq-street'), suburb: v('cq-suburb'), state: v('cq-state'), postcode: v('cq-pc'), company: D.business ? v('cq-company') : '', abn: D.business ? v('cq-abn').replace(/\s/g,'') : '' };
    if(part === 0){
      if(!a.make || !a.model){ err('Please choose the make and enter the model.'); return; }
      if(D.idRequired && !a.ident){ err('Please enter the ' + D.idLabel.charAt(0).toLowerCase() + D.idLabel.slice(1) + '.'); return; }
      part = 1; showPart(); return;
    }
    if(part === 1){
      if(!a.street || !a.suburb || !a.state){ err('Please enter your street address, suburb and state.'); return; }
      if(!/^\d{4}$/.test(a.postcode)){ err('Please enter a 4-digit postcode.'); return; }
      if(a.abn && !/^\d{11}$/.test(a.abn)){ err('An ABN has 11 digits. Please check it, or leave it blank.'); return; }
      part = 2; showPart(); return;
    }
    var ewc = document.querySelector('input[name="cq-ew"]:checked'); a.ew = ewc ? ewc.value : ''; a.ewEnd = a.ew === 'yes' ? v('cq-ew-end') : '';
    if(!a.ew){ err('Please tell us whether the ' + D.noun + ' is still covered by a manufacturer\'s or dealer warranty.'); return; }
    if(a.ew === 'yes' && !/^\d{4}-\d{2}-\d{2}$/.test(a.ewEnd)){ err('Please enter the date that warranty ends, so your cover can start the day after.'); return; }
    if(a.ew === 'yes' && a.ewEnd < new Date().toISOString().slice(0,10)){ err('That end date is in the past. If the warranty has already ended, choose "No, it has ended".'); return; }
    if(D.seaworthy && !STAFF && !document.getElementById('cq-sea').checked){ err('Cover is only available if the ' + D.noun + ' is seaworthy. Please tick the box to confirm, or request a callback instead.'); return; }
    S.asset = a; go('finish');
  });
};

R.finish = function(){
  if(STAFF){ renderStaff(); return; }
  if(S.mode === 'lead' || S.level === null){ renderLead(); } else { renderPay(); }
};
R.msg = function(){
  q(esc(S.msg.t), esc(S.msg.h));
  h('<p class="cq-note">Questions? Call <a href="tel:0485007300">0485 007 300</a> or email <a href="mailto:info@mydriveshield.com.au">info@mydriveshield.com.au</a>.</p>');
};

/* ---- staff and partner portal: email a pay link ---- */
function money2(n){ return '$' + Number(n).toLocaleString('en-AU', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 }); }
function renderStaff(){
  var p = price(), isP = STAFF.type === 'partner', floor = Math.ceil(p * 0.56);
  var fee = Math.round((STAFF.rate || 0.15) * p * 100) / 100;
  var buyDisc = (isP && STAFF.buyDisc > 0 && STAFF.buyDisc <= 0.35) ? STAFF.buyDisc : 0, buy = Math.ceil(p * (1 - buyDisc));
  q('Email the pay link', isP ? 'Your client gets the quote by email and pays MyDriveShield by card. The link expires after 7 days.' : 'The customer gets the quote by email with a secure pay link. The link expires after 7 days. The price is checked again when they pay.');
  h(sumHtml() +
    (isP
      ? (STAFF.warranty
          ? (buyDisc
              ? '<div class="cq-field"><label>Who pays MyDriveShield?</label><div class="cq-radios" style="flex-direction:column;align-items:flex-start">' +
                  '<label style="align-items:flex-start;font-weight:500"><input type="radio" name="cq-st-mode" value="customer" checked style="margin-top:4px"> <span>My customer pays MyDriveShield by pay link. You earn <b>' + money2(fee) + '</b>, paid 31 days after payment.</span></label>' +
                  '<label style="align-items:flex-start;font-weight:500"><input type="radio" name="cq-st-mode" value="partner" style="margin-top:4px"> <span>I collect from my customer and pay MyDriveShield <b>' + money(buy) + '</b>. The pay link comes to me.</span></label></div></div>'
              : '<p class="cq-note">Your referral fee if your client buys: <b>' + money2(fee) + '</b>, payable 31 days after payment (after the 30-day cooling-off period).</p>') +
            '<label class="cq-tick"><input type="checkbox" id="cq-st-client"> My client asked me for this quote.</label>'
          : '<p class="cq-note">Your login is set up for roadside assistance only. Contact MyDriveShield to add warranty quotes.</p>')
      : '<div class="cq-field"><label for="cq-st-price">Price to send <small>(optional discount)</small></label><input id="cq-st-price" inputmode="decimal" placeholder="' + p + '">' +
          '<p class="cq-note" style="margin-top:6px">List price ' + money(p) + '. Lowest ' + money(floor) + ' (MyDriveShield earns nothing at that price).</p></div>' +
        '<div class="cq-field"><label for="cq-st-basis">How did the conversation start?</label><select id="cq-st-basis"><option value="">Choose</option>' +
          '<option value="inbound">Customer called or emailed us</option><option value="callback">Customer asked for a callback</option><option value="existing">Existing customer or referral</option></select></div>') +
    '<label class="cq-tick"><input type="checkbox" id="cq-st-ok"> <span id="cq-st-ok-t">The customer agreed to receive this quote by email.</span></label>' +
    '<div class="cq-field"><label for="cq-st-note">Note for MyDriveShield <small>(optional)</small></label><input id="cq-st-note" maxlength="200"></div>' +
    '<div class="cq-err"></div><button class="cq-next" id="cq-st-send">Email the pay link →</button>');
  var modeOf = function(){ var r = document.querySelector('input[name="cq-st-mode"]:checked'); return r ? r.value : 'customer'; };
  var mr = document.querySelectorAll('input[name="cq-st-mode"]');
  for(var mi = 0; mi < mr.length; mi++) mr[mi].addEventListener('change', function(){
    var b = modeOf() === 'partner';
    document.getElementById('cq-st-ok-t').textContent = b ? 'The customer agreed to MyDriveShield issuing the warranty in their name with these details.' : 'The customer agreed to receive this quote by email.';
    document.getElementById('cq-st-send').textContent = b ? 'Email the pay link to me →' : 'Email the pay link →';
  });
  document.getElementById('cq-st-send').addEventListener('click', function(){
    var btn = this, v = function(id){ var e = document.getElementById(id); return e ? (e.value || '').trim() : ''; };
    var basis = isP ? 'client' : v('cq-st-basis'), priceIn = v('cq-st-price').replace(/[^\d.]/g, '');
    if(isP && !STAFF.warranty){ err('Your login is set up for roadside assistance only.'); return; }
    if(isP && !document.getElementById('cq-st-client').checked){ err('Please confirm your client asked you for this quote.'); return; }
    if(!isP && !basis){ err('Choose how the conversation started.'); return; }
    if(priceIn && (+priceIn > p || +priceIn < floor)){ err('The price must be between ' + money(floor) + ' and ' + money(p) + '.'); return; }
    if(!document.getElementById('cq-st-ok').checked){ err('Please confirm the customer agreed to receive this quote by email.'); return; }
    btn.disabled = true; btn.innerHTML = '<span class="cq-spin"></span> Sending…';
    var a = S.asset;
    var mode = isP ? modeOf() : 'customer';
    var payload = { action: 'create', sid: STAFF.sid, mode: mode, basis: basis, note: v('cq-st-note'), price: isP ? '' : priceIn,
      quote: { category: D.key, band: S.band, level: D.levels[S.level].n, termMonths: D.months[S.term], year: S.year, odo: S.km === null ? 0 : S.km,
        make: a.make, model: a.model, total: p, label: productLabel() },
      customer: { first: S.who.first, last: S.who.last, email: S.who.email, phone: S.who.phone },
      details: { ident: a.ident, company: a.company, abn: a.abn, street: a.street, suburb: a.suburb, state: a.state, postcode: a.postcode, ew: a.ew, ewEnd: a.ewEnd } };
    fetch(STAFF_API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) })
      .then(function(r){ return r.json(); })
      .then(function(d){
        if(!d.ok){
          if(d.code === 'session'){ try{ localStorage.removeItem('mds_staff'); }catch(e){} location.href = '/staff/'; return; }
          throw new Error(d.error || 'The pay link could not be created.');
        }
        track('staff_pay_link', { category: D.key, value: d.total, currency: 'AUD' });
        body.innerHTML = ''; bar.classList.remove('on');
        h('<div class="cq-ok"><div class="big">✅</div><h3>Pay link sent: ' + esc(d.ref) + '</h3>' +
          '<p>Emailed to ' + esc(d.payTo || S.who.email) + ' for ' + money2(d.total) + ' incl. GST. It expires on ' + esc(d.expires) + '.</p>' +
          (d.mode === 'partner' ? '<p>You pay MyDriveShield ' + money2(d.total) + '. The warranty is issued in ' + esc(S.who.first + ' ' + S.who.last) + '’s name once paid, and we email you a copy of the schedule.</p>' :
          '<p>' + (isP ? 'Your referral fee if paid: ' : 'Your commission if paid: ') + '<b>' + money2(d.commission) + '</b>.</p>') +
          '<p class="cq-note" style="word-break:break-all">Link: <a href="' + esc(d.link) + '">' + esc(d.link) + '</a></p>' +
          '<p><a class="cq-next" style="display:block;text-align:center;text-decoration:none" href="/staff/">Back to my quotes</a></p></div>');
      })
      .catch(function(e){ btn.disabled = false; btn.textContent = 'Try again →'; err(e && e.message ? e.message : 'Could not reach the server. Try again.'); });
  });
}

/* ---- pay link (?q=...): load the saved quote and go straight to payment ---- */
function openLink(){
  var fail = function(t, hlp){ S.msg = { t: t, h: hlp }; S.hist = ['msg']; open(); };
  fetch(STAFF_API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'quote', q: LINKQ }) })
    .then(function(r){ return r.json(); })
    .then(function(d){
      if(!d.ok){
        if(d.code === 'paid') return fail('This quote has been paid', 'Thank you. Your warranty schedule is emailed once Integrity issues it.');
        if(d.code === 'expired') return fail('This quote has expired', 'Quotes are valid for 7 days. Call us and we’ll send you a new one.');
        return fail('We couldn’t find this quote', 'Check you opened the full link from the email, or call us.');
      }
      var qq = d.quote || {}, det = d.details || {}, c = d.customer || {};
      var lv = -1; D.levels.forEach(function(L, i){ if(L.n === +qq.level) lv = i; });
      var ti = D.months.indexOf(+qq.termMonths);
      var bandOk = D.bands ? D.bands.some(function(b){ return b.k === qq.band; }) : qq.band === 'one';
      if(qq.category !== D.key || lv < 0 || ti < 0 || !bandOk) return fail('This quote is for a different product', 'Open the link exactly as it was emailed, or call us.');
      S.band = qq.band; S.level = lv; S.term = ti; S.year = +qq.year; S.km = D.km ? +qq.odo : null;
      S.who = { first: c.first || '', last: c.last || '', email: c.email || '', phone: c.phone || '' };
      S.asset = { make: qq.make || '', model: qq.model || '', ident: det.ident || det.rego || det.vin || '', street: det.street || '', suburb: det.suburb || '', state: det.state || '',
        postcode: det.postcode || '', company: det.company || '', abn: det.abn || '', ew: det.ew || '', ewEnd: det.ewEnd || '' };
      S.link = { ref: d.ref, total: d.total, by: d.staffName || '', expires: d.expires || '' };
      S.mode = 'pay'; S.hist = ['finish']; open();
      track('cat_quote_paylink_open', { category: D.key });
    })
    .catch(function(){ fail('We couldn’t load your quote', 'Please try the link again in a minute, or call us.'); });
}

/* ---- lead (locked price / over limits / payment fallback) ---- */
function leadPayload(extraNote){
  var p = price();
  var notes = ['CATEGORY CHECKOUT (' + D.name + ')',
    S.level !== null ? 'Selected on site: ' + productLabel() + ' | Price shown: ' + money(p) + ' incl. GST' : 'Over eligibility limits. Asked us to check what is possible',
    cap1(D.noun) + ': ' + S.asset.make + ' ' + S.asset.model + ', ' + S.year + (S.km !== null ? ', ' + S.km.toLocaleString('en-AU') + ' ' + D.kmUnit : '') + (S.asset.ident ? ', ' + D.idLabel + ': ' + S.asset.ident : ''),
    (S.asset.ew ? 'Manufacturer/dealer warranty: ' + (S.asset.ew === 'yes' ? 'yes, ends ' + startText(S.asset.ewEnd, 0) + ' (Integrity cover starts ' + startText(S.asset.ewEnd, 1) + ')' : S.asset.ew === 'no' ? 'no, ended' : 'not sure') : ''),
    (S.asset.company ? 'Company: ' + S.asset.company + (S.asset.abn ? ', ABN ' + S.asset.abn : '') : ''),
    extraNote || '', 'Consent given: ' + new Date().toISOString()].filter(Boolean).join(' | ');
  return {
    source: 'website-quote', leadType: 'private-callback',
    partner: { firstName: 'Website', lastName: 'Category checkout', email: 'info@mydriveshield.com.au', phone: '', company: 'mydriveshield.com.au' + location.pathname, type: 'website' },
    client: { firstName: S.who.first, lastName: S.who.last, email: S.who.email, phone: S.who.phone, state: S.asset.state, suburb: S.asset.suburb, postcode: S.asset.postcode, street: S.asset.street, preferredContact: 'phone', bestTime: '' },
    vehicle: { make: S.asset.make, model: S.asset.model, year: S.year, odo: S.km, category: D.key },
    productInterest: (S.level !== null ? productLabel() : D.name + ' (over limits, review)') ,
    estimatedValue: p || null, notes: notes,
    consent: { marketingContact: true, privacy: true, timestamp: new Date().toISOString(), text: 'Customer asked to be contacted about this quote (category checkout).' },
    attribution: { page: location.pathname, referrer: document.referrer || '' },
    submittedAt: new Date().toISOString()
  };
}
function renderLead(){
  var p = price();
  q(p !== null ? 'Lock in ' + money(p) : 'Nearly done', p !== null ? 'We’ll call to confirm the details, send you the PDS and a secure pay link. Nothing is charged now.' : 'We’ll check what’s possible and call you back within one business day.');
  h((p !== null ? sumHtml() : '') +
    '<label class="cq-tick"><input type="checkbox" id="cq-ok"> You may contact me by phone, SMS or email about this quote.</label>' +
    '<div class="cq-err"></div><button class="cq-next" id="cq-send">' + (p !== null ? 'Lock in this price →' : 'Send →') + '</button>');
  document.getElementById('cq-send').addEventListener('click', function(){
    if(S.who.hp){ return; }
    if(!document.getElementById('cq-ok').checked){ err('Please tick the box so we’re allowed to contact you.'); return; }
    submitLead('Customer chose: lock price and call back', document.getElementById('cq-send'));
  });
}
function submitLead(note, btn){
  btn.disabled = true; btn.innerHTML = '<span class="cq-spin"></span> Sending…';
  fetch(CFG.LEAD, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(leadPayload(note)) })
    .then(function(r){ if(!r.ok) throw new Error(r.status); return r; })
    .then(function(){
      track('quote_request', { value: price() || 0, currency: 'AUD', product: D.key, lead_source: 'category-checkout' });
      body.innerHTML = '';
      h('<div class="cq-ok"><div class="big">✅</div><h3>' + (price() !== null ? 'Price locked: ' + money(price()) : 'Request sent') + '</h3>' +
        '<p>Thanks ' + esc(S.who.first) + '. We’ll call you on ' + esc(S.who.phone) + ' within one business day' + (price() !== null ? ' and send your secure pay link' : '') + '.</p>' +
        '<p class="cq-note">Questions now? Call <a href="tel:0485007300">0485 007 300</a>.</p></div>');
      bar.classList.remove('on');
    })
    .catch(function(){
      btn.disabled = false; btn.textContent = 'Try again →';
      err('Sorry, that didn’t send. Please try again, or call 0485 007 300.');
    });
}
function sumHtml(){
  var p = price();
  return '<div class="cq-sum">' +
    '<div class="row"><span>' + esc(productLabel()) + '</span><span></span></div>' +
    '<div class="row"><span>' + esc(S.asset.make + ' ' + S.asset.model) + ', ' + S.year + '</span><span></span></div>' +
    (S.asset.ew === 'yes' ? '<div class="row"><span>Cover starts</span><span>' + startText(S.asset.ewEnd, 1) + '</span></div>' : '') +
    '<div class="row tot"><span>Total, incl. GST</span><span>' + money(p) + '</span></div></div>';
}

/* ---- payment ---- */
function renderPay(){
  var p = price();
  q('Check and pay', 'Secure card payment by Stripe. Your warranty is lodged with Integrity after payment; cover starts ' + (S.asset.ew === 'yes' ? 'on ' + startText(S.asset.ewEnd, 1) + ', the day after your current warranty ends.' : 'when Integrity issues your schedule.'));
  h((S.link ? '<p class="cq-note">Quote ' + esc(S.link.ref) + (S.link.by ? ' from ' + esc(S.link.by) : '') + (S.link.expires ? ', valid until ' + esc(S.link.expires) : '') + '. Check the details below before you pay.</p>' : '') + sumHtml() +
    (S.link && D.seaworthy ? '<label class="cq-tick"><input type="checkbox" id="cq-sea"> The ' + esc(D.noun) + ' is seaworthy and in working order (a PDS condition of cover).</label>' : '') +
    '<label class="cq-tick"><input type="checkbox" id="cq-pds"> I’ve had the chance to read the <a href="' + D.pds + '" target="_blank" rel="noopener">' + esc(D.pdsName) + '</a> and the details I’ve given are true.</label>' +
    '<h3 class="cq-payhow">How do you want to pay?</h3><p class="cq-note" id="cq-payhow-sub" style="margin-top:0">Tap one to choose it.</p><div id="cq-payel"></div><p class="cq-knote" id="cq-knote" style="display:none"></p><div class="cq-err"></div>' +
    '<button class="cq-next" id="cq-pay"><span id="cq-pay-t">Pay ' + money(p) + ' securely →</span></button>' +
    '<p class="cq-note">30-day cooling off with a full refund if no claim is paid. If your ' + esc(D.noun) + ' can’t be accepted by Integrity, we tell you and refund in full. Payments secured by Stripe; we never store card details.</p>');
  startStripe();
  document.getElementById('cq-pay').addEventListener('click', submitPay);
}
function loadStripeJs(){
  return new Promise(function(res, rej){
    if(window.Stripe) return res();
    var s = document.createElement('script'); s.src = 'https://js.stripe.com/v3/'; s.onload = res; s.onerror = rej;
    document.head.appendChild(s);
  });
}
function intentPayload(){
  /* The server (n8n "Validate + sanitise input") reprices from category + band + level + termMonths. */
  return {
    amount: Math.round(price() * 100),
    customerName: S.who.first + ' ' + S.who.last, firstName: S.who.first, lastName: S.who.last,
    email: S.who.email, phone: S.who.phone,
    product: productLabel(), category: D.key, source: 'category-checkout',
    band: S.band, level: D.levels[S.level].n, termMonths: D.months[S.term], duration: D.months[S.term] + ' months',
    vehicleMake: S.asset.make, vehicleModel: S.asset.model, vehicleYear: S.year,
    odometer: S.km === null ? '' : S.km, kmUnit: D.kmUnit,
    ident: S.asset.ident, identLabel: D.idLabel, seaworthy: !!D.seaworthy,
    street: S.asset.street, suburb: S.asset.suburb, state: S.asset.state, postcode: S.asset.postcode,
    company: S.asset.company || '', abn: S.asset.abn || '',
    existingWarranty: S.asset.ew || '', existingWarrantyEnd: S.asset.ewEnd || '',
    roadside: 'none', awd: false,
    termsAccepted: true, termsAcceptedAt: new Date().toISOString(), pdsVersion: D.pdsName,
    quoteRef: S.link ? S.link.ref : ''
  };
}
function addrSuggest(){
  var go = function(){ try{ window.MDSAddr.attach(document.getElementById('cq-suburb'), document.getElementById('cq-pc'), document.getElementById('cq-state')); }catch(e){} };
  if(window.MDSAddr){ go(); return; }
  if(document.getElementById('mds-addr-js')) { document.getElementById('mds-addr-js').addEventListener('load', go); return; }
  var sc = document.createElement('script'); sc.id = 'mds-addr-js'; sc.src = '/assets/addr-suggest.js?v=20261220b'; sc.onload = go; document.head.appendChild(sc);
}
var payMethod = '';
function payLabel(){
  var t = document.getElementById('cq-pay-t'), n = document.getElementById('cq-knote'); if(!t) return;
  var p = price();
  if(payMethod === 'klarna'){
    t.textContent = 'Continue with Klarna →';
    if(n){
      var part = (Math.round(p * 100) / 4 / 100).toLocaleString('en-AU', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
      n.innerHTML = (p <= 2000 ? '<b>4 interest-free payments of $' + part + '</b>, one every 2 weeks. ' : '') + 'You finish on Klarna’s secure page after you tap the button. Subject to Klarna approval; fees may apply. <a href="https://www.klarna.com/au/payments/pay-in-4/" target="_blank" rel="noopener">How it works</a>';
      n.style.display = '';
    }
  } else { t.textContent = 'Pay ' + money(p) + ' securely →'; if(n) n.style.display = 'none'; }
}
function startStripe(){
  payReady = false; elements = null; payEl = null;
  Promise.all([
    loadStripeJs(),
    fetch(CFG.INTENT, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(intentPayload()) })
      .then(function(r){ if(!r.ok) throw new Error('intent ' + r.status); return r.json(); })
  ]).then(function(rr){
    var secret = rr[1] && rr[1].clientSecret;
    if(!secret) throw new Error('no clientSecret');
    stripe = Stripe(CFG.PK);
    elements = stripe.elements({ clientSecret: secret });
    try{ payEl = elements.create('payment', { layout: { type: 'accordion', defaultCollapsed: true, radios: true, spacedAccordionItems: true } }); }
    catch(e){ payEl = elements.create('payment', { layout: 'tabs' }); }
    payEl.mount('#cq-payel');
    payMethod = '';
    if(payEl.on) payEl.on('change', function(ev){
      payMethod = (ev && !ev.collapsed && ev.value && ev.value.type) || '';
      var sub = document.getElementById('cq-payhow-sub'); if(sub) sub.style.display = payMethod ? 'none' : '';
      payLabel();
    });
    payReady = true;
  }).catch(function(e){
    /* Payment can't be started (payment server not reachable or product not accepted yet).
       Fall back to locked price + pay link so the customer is never dead-ended. */
    track('cat_quote_pay_fallback', { category: D.key, reason: String(e && e.message || e) });
    S.mode = 'lead';
    body.innerHTML = '';
    q('Almost there: we’ll send your secure pay link', 'Online card payment isn’t available for this product right now. Your price is locked at ' + money(price()) + ' and we’ll email your secure Stripe pay link within one business day. Nothing is charged now.');
    h(sumHtml() + '<label class="cq-tick"><input type="checkbox" id="cq-ok" checked> You may contact me by phone, SMS or email about this order.</label>' +
      '<div class="cq-err"></div><button class="cq-next" id="cq-send">Lock in this price →</button>');
    document.getElementById('cq-send').addEventListener('click', function(){
      if(!document.getElementById('cq-ok').checked){ err('Please tick the box so we’re allowed to contact you.'); return; }
      submitLead('Customer tried to PAY BY CARD , send pay link (online payment unavailable: ' + new Date().toISOString() + ')', document.getElementById('cq-send'));
    });
  });
}
function submitPay(){
  var sea = document.getElementById('cq-sea');
  if(sea && !sea.checked){ err('Cover is only available if the ' + D.noun + ' is seaworthy. Please tick the box to confirm, or call us.'); return; }
  if(!document.getElementById('cq-pds').checked){ err('Please tick the box to confirm you’ve had the chance to read the PDS.'); return; }
  if(S.who.hp) return;
  if(!payReady || !elements){ err('The payment form is still loading. Give it a second and try again.'); return; }
  var btn = document.getElementById('cq-pay');
  btn.disabled = true; document.getElementById('cq-pay-t').innerHTML = '<span class="cq-spin"></span> Processing…';
  track('cat_quote_pay_attempt', { category: D.key, value: price(), currency: 'AUD' });
  elements.submit().then(function(r){
    if(r && r.error) throw r.error;
    return stripe.confirmPayment({
      elements: elements,
      confirmParams: {
        return_url: location.origin + '/confirmation.html?amount=' + price(),
        payment_method_data: { billing_details: { name: S.who.first + ' ' + S.who.last, email: S.who.email, phone: S.who.phone,
          address: { city: S.asset.suburb, state: S.asset.state, country: 'AU' } } }
      }
    });
  }).then(function(r){
    if(r && r.error) throw r.error;
  }).catch(function(e){
    btn.disabled = false; payLabel();
    err(e && e.message ? e.message : 'Sorry, the payment could not be completed. Please try again or call 0485 007 300.');
  });
}

/* ---- wire up the page ---- */
/* ---- level box: live price by term (and cover type) ---- */
function termLabel(m){ return m % 12 === 0 ? (m/12) + (m === 12 ? ' year' : ' years') : m + ' months'; }
function liveBox(){
  var box = document.querySelector('.lv-box'); if(!box) return;
  var cols = box.querySelectorAll('.lv'); if(cols.length !== D.levels.length) return;
  var band = D.bands ? D.bands[0].k : 'one', term = D.defTerm || 0;
  var ctl = document.createElement('div'); ctl.className = 'lv-ctl';
  var html = '';
  if(D.bands){
    html += '<div class="lv-seg" role="group" aria-label="' + esc(D.bandRowLabel || 'Cover') + '">' + D.bands.map(function(b, i){
      return '<button type="button" data-b="' + b.k + '" class="' + (i === 0 ? 'on' : '') + '">' + esc(('inName' in b) ? D.noun.charAt(0).toUpperCase() + D.noun.slice(1) + (b.inName ? ' ' + b.inName : '') : b.label) + '</button>'; }).join('') + '</div>';
  }
  html += '<div class="lv-tl">How long?</div><div class="lv-seg lv-terms" role="group" aria-label="Term">' + D.months.map(function(m, i){
    return '<button type="button" data-t="' + i + '" class="' + (i === term ? 'on' : '') + '">' + termLabel(m).replace(' years',' yrs').replace(' year',' yr').replace(' months',' mths') + '</button>'; }).join('') + '</div>';
  ctl.innerHTML = html;
  box.parentNode.insertBefore(ctl, box);
  function upd(){
    for(var i = 0; i < cols.length; i++){
      var f = cols[i].querySelector('.lv-from');
      f.innerHTML = termLabel(D.months[term]) + ' <b>' + money(D.price[band][i][term]) + '</b>';
    }
    S.term = term; if(D.bands) S.band = band;
  }
  var tb = ctl.querySelectorAll('.lv-terms button');
  for(var ti = 0; ti < tb.length; ti++) tb[ti].addEventListener('click', function(e){
    term = +e.currentTarget.getAttribute('data-t');
    for(var k = 0; k < tb.length; k++) tb[k].classList.toggle('on', tb[k] === e.currentTarget);
    upd();
  });
  var segs = ctl.querySelectorAll('.lv-seg:not(.lv-terms) button');
  for(var j = 0; j < segs.length; j++) segs[j].addEventListener('click', function(e){
    band = e.currentTarget.getAttribute('data-b');
    for(var k = 0; k < segs.length; k++) segs[k].classList.toggle('on', segs[k] === e.currentTarget);
    upd();
  });
  var foot = box.nextElementSibling; if(foot && foot.classList.contains('lv-foot')) foot.textContent = 'Prices include GST. Tap a term to see its price.';
  upd();
}

function wire(){
  var ctas = document.querySelectorAll('[data-cat="' + D.key + '"]');
  for(var i = 0; i < ctas.length; i++) (function(a){
    a.addEventListener('click', function(e){ e.preventDefault(); open(); });
  })(ctas[i]);
}
function boot(){ wire(); try{ liveBox(); }catch(e){} if(LINKQ) openLink(); else if(STAFF || /[?&]price=1\b/.test(location.search)) open(); }
if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
