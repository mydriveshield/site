// ===== Screens mode (29/11/2026). One question per screen for the price flow, on phones and desktop.
// Not used for staff quotes, customer pay links, or ?classic=1: those keep the single-page layout.
(function(){
  const quote = document.getElementById('quote'); if(!quote) return;
  const classic = /[?&]classic=1\b/.test(location.search) || /[?&]q=[A-Za-z0-9_-]{16,64}/.test(location.search) || /[?&]staff=1\b/.test(location.search) || (typeof staffMode!=='undefined' && !!staffMode);
  if(classic) return;
  document.documentElement.classList.add('screens');
  const $ = id => document.getElementById(id);
  const grp = id => { const e = $(id); return e ? (e.closest('.form-group') || e) : null; };
  const val = id => (($(id)||{}).value || '').trim();
  const wrap = quote.querySelector('.wizard-wrap');

  // Chrome: top bar, question heading, bottom bar
  const top = document.createElement('div'); top.id = 'app-top';
  top.innerHTML = '<div class="app-bk"><button type="button" id="app-back" aria-label="Back">&lsaquo;</button><span>Back</span></div><div class="app-pg"><div class="app-prog" role="progressbar" aria-label="Progress" aria-valuemin="0" aria-valuemax="100"><i id="app-prog-i"></i></div><span id="app-steps"></span></div><button type="button" id="app-help" aria-label="Ask a question">?</button><button type="button" id="app-x" aria-label="Close and return to the home page">&times;</button>';
  quote.insertBefore(top, quote.firstChild);
  const head = document.createElement('div'); head.id = 'app-head';
  head.innerHTML = '<h2 id="app-q" tabindex="-1"></h2><p id="app-hint"></p>';
  wrap.insertBefore(head, wrap.firstChild);
  const bar = document.createElement('div'); bar.id = 'app-bar';
  bar.innerHTML = '<div><div id="app-price"></div><button type="button" class="btn btn-primary btn-lg" id="app-next">Next</button></div>';
  quote.appendChild(bar);
  const msg = document.createElement('p'); msg.id = 'app-msg'; msg.setAttribute('role','alert'); wrap.appendChild(msg);

  const isRs = () => state.product === 'roadside';
  const need = (id, text) => { if(val(id)) return true; say(text); const e = $(id); e && e.focus(); return false; };
  function say(t){ msg.textContent = t || ''; if(t) msg.scrollIntoView({block:'nearest'}); }
  function streetOk(){
    const street = val('c-street');
    if(/^\s*(p\.?\s*o\.?\s*box|gpo\b|locked bag|private bag)/i.test(street)){ say('Please enter the street address where the vehicle is kept. A PO Box cannot be used.'); return false; }
    if(!/\d/.test(street) || !/[A-Za-z]{3,}/.test(street) || street.toLowerCase() === val('c-suburb').toLowerCase()){ say('Please enter your full street address, including the number and street name.'); return false; }
    return true;
  }
  // Which details screen a sign-up message belongs to: 1 address, 2 vehicle, 3 purchase, 4 the six questions
  function signupScreen(m){
    if(/street address|PO Box/i.test(m)) return 1;
    if(typeof isWarrantySale==='function' && !isWarrantySale()) return 2;
    if(/registration|registered in|VIN/i.test(m)) return 2;
    if(/six questions|can't sell this warranty online/i.test(m)) return 4;
    return 3;
  }
  function signupOk(n){ const m = validateSignup(); if(m && signupScreen(m) <= n){ say(m); return false; } return true; }
  const wsale = () => typeof isWarrantySale!=='function' || isWarrantySale();

  // ---- Make: type to search, or tap (replaces the 75-item drop-down) ----
  const MAKE_TOP = ['TOYOTA','MAZDA','HYUNDAI','KIA','FORD','MITSUBISHI','NISSAN','SUBARU','VOLKSWAGEN','HONDA','MERCEDES-BENZ','BMW','AUDI','ISUZU','SUZUKI','HOLDEN'];
  const MAKE_ALIAS = { vw:'VOLKSWAGEN', merc:'MERCEDES-BENZ', mercedes:'MERCEDES-BENZ', benz:'MERCEDES-BENZ', chevy:'CHEVROLET', landrover:'LAND ROVER', rangerover:'LAND ROVER', mini:'MINI', ssangyong:'SSANGYONG', greatwall:'GREAT WALL', maybach:'MERCEDES-BENZ', mercedesmaybach:'MERCEDES-BENZ' };
  // Sub-brands sold under another make: picking the make from this alias pre-fills the model box.
  const ALIAS_MODEL = { maybach:'Maybach', mercedesmaybach:'Maybach' };
  const aliasKey = q => MAKE_ALIAS[q] ? q : (q.length >= 3 ? Object.keys(MAKE_ALIAS).find(k => k.startsWith(q)) : '') || '';
  const makeNames = () => [...$('v-make').options].map(o => o.value).filter(Boolean);
  const pretty = m => m.length <= 3 ? m : m.toLowerCase().replace(/(^|[ -])([a-z])/g, (x,a,b) => a + b.toUpperCase());
  const compact = t => String(t||'').toLowerCase().replace(/[^a-z0-9]/g,'');
  const mk = document.createElement('div'); mk.id = 'mk-pick';
  mk.innerHTML = '<input type="text" id="mk-q" placeholder="Type the make, e.g. Toyota" autocomplete="off" autocapitalize="words" enterkeyhint="go" aria-label="Vehicle make"><div id="mk-list" role="listbox" aria-label="Makes"></div>';
  $('v-make').insertAdjacentElement('afterend', mk);
  function mkMatches(){
    const q = compact($('mk-q').value), all = makeNames();
    if(!q) return { items: MAKE_TOP.filter(m => all.includes(m)), top:true };
    const alias = MAKE_ALIAS[aliasKey(q)];
    const starts = all.filter(m => compact(m).startsWith(q)), has = all.filter(m => !compact(m).startsWith(q) && compact(m).includes(q));
    let items = starts.concat(has);
    if(alias && all.includes(alias)) items = [alias].concat(items.filter(m => m !== alias));
    return { items, top:false };
  }
  function mkRender(){
    const { items, top } = mkMatches(), cur = $('v-make').value;
    const ak = aliasKey(compact($('mk-q').value)), hint = ALIAS_MODEL[ak] || '';
    $('mk-list').innerHTML = (top ? '<div class="mk-head">Popular makes (or type yours above)</div>' : '') +
      (items.length ? items.map(m => '<button type="button" class="mk-opt' + (m === cur ? ' on' : '') + '" role="option" data-v="' + m + '">' + pretty(m) + (hint && m === MAKE_ALIAS[ak] ? ' <small style="font-weight:500;opacity:.75">(' + hint + ')</small>' : '') + '</button>').join('')
        : '<div class="mk-none">No match. Check the spelling, or call 0485 007 300 and we will help.</div>');
  }
  function mkPick(m){
    const ak = aliasKey(compact($('mk-q').value)), pre = (MAKE_ALIAS[ak] === m && ALIAS_MODEL[ak]) || '';
    const sel = $('v-make'); sel.value = m; $('mk-q').value = pretty(m);
    sel.dispatchEvent(new Event('change', { bubbles:true }));
    if(pre){ const mo = $('v-model'); if(mo){ mo.value = pre + ' '; mo.dispatchEvent(new Event('input', { bubbles:true })); } }
    mkRender();
  }
  $('mk-q').addEventListener('input', () => { $('v-make').value = ''; mkRender(); });
  $('mk-q').addEventListener('keydown', e => { if(e.key === 'Enter'){ e.preventDefault(); e.stopPropagation(); const { items } = mkMatches(); if(items.length && !$('v-make').value) mkPick(items[0]); else if($('v-make').value) next(); } });
  $('mk-list').addEventListener('click', e => { const b = e.target.closest('.mk-opt'); if(b) mkPick(b.dataset.v); });
  function makeOk(){
    if(val('v-make')) return true;
    const { items } = mkMatches(); const q = compact($('mk-q').value);
    if(q && items.length){ const exact = items.find(m => compact(m) === q) || (items.length === 1 ? items[0] : null); if(exact){ mkPick(exact); return true; } }
    say(q ? 'Please tap the make from the list.' : 'Please type or tap the make.'); $('mk-q').focus(); return false;
  }

  // ---- Year: tap a year or type it ----
  const yr = document.createElement('div'); yr.id = 'yr-pick';
  const thisYear = new Date().getFullYear();
  let chips = ''; for(let y = thisYear; y > thisYear - 20; y--) chips += '<button type="button" class="yr-opt" data-y="' + y + '">' + y + '</button>';
  yr.innerHTML = '<input type="text" id="yr-q" inputmode="numeric" pattern="[0-9]*" maxlength="4" placeholder="Older car? Type the year, e.g. 1998" autocomplete="off" aria-label="Year of manufacture"><div id="yr-list">' + chips + '</div>';
  $('v-year').insertAdjacentElement('afterend', yr);
  function yrMark(){ const v = $('v-year').value; yr.querySelectorAll('.yr-opt').forEach(b => b.classList.toggle('on', b.dataset.y === v)); }
  function yrSet(v){ $('v-year').value = v; $('v-year').dispatchEvent(new Event('change', { bubbles:true })); yrMark(); }
  yr.querySelector('#yr-list').addEventListener('click', e => { const b = e.target.closest('.yr-opt'); if(!b) return; $('yr-q').value = b.dataset.y; yrSet(b.dataset.y); });
  $('yr-q').addEventListener('input', () => {
    const v = $('yr-q').value.replace(/\D/g,'').slice(0,4); $('yr-q').value = v;
    if(v.length === 4){ const y = +v; if(y > thisYear) { $('v-year').value = ''; yrMark(); say('That year is in the future. Please check it.'); return; } if(y < 1950){ $('v-year').value = ''; yrMark(); say('Please check the year. For cars made before 1950, call 0485 007 300.'); return; } say(''); $('v-year').value = String(y); recalcCategory(); yrMark(); }
    else { $('v-year').value = ''; yrMark(); }
  });
  $('yr-q').addEventListener('keydown', e => { if(e.key === 'Enter'){ e.preventDefault(); e.stopPropagation(); next(); } });
  function yearOk(){ if(val('v-year')) return true; say($('yr-q').value ? 'Please type all four digits of the year, for example 2016.' : 'Please tap or type the year.'); $('yr-q').focus(); return false; }

  // ---- Level screen wording (one level or several) ----
  const levelBox = () => sliders.map(x => x.box).find(b => { const blk = b.closest('[id$="-duration"]'); return blk && blk.offsetParent !== null; });
  const levelGrid = () => { const b = levelBox(); return b ? b.parentElement.querySelector('.level-grid') : null; };
  function levelCount(){ const g = levelGrid(); return g ? [...g.querySelectorAll('.lv-btn')].filter(b => !b.classList.contains('disabled') && b.style.display !== 'none').length : 0; }
  function levelHint(){
    const g = levelGrid(), n = levelCount();
    if(n > 1) return 'Drag the dot or tap a level. Your price is at the bottom.' + (g.querySelector('.lv-btn.disabled') ? ' Higher limits are by application, below.' : '');
    const lock = g ? [...g.querySelectorAll('.lv-btn.disabled')].length : 0;
    const b = g && [...g.querySelectorAll('.lv-btn')].find(x => !x.classList.contains('disabled') && x.style.display !== 'none');
    const lim = b && b.querySelector('.lv-limit') ? b.querySelector('.lv-limit').textContent.replace('/claim',' per claim').trim() : '';
    return 'Because of your car\'s age and kilometres, one level of cover is available' + (lim && lim.indexOf('/') < 0 ? ' (' + lim + ')' : '') + '. Choose how long you want it for.' + (lock ? ' Higher limits are by application, below.' : '');
  }

  const SUBS = {
    1: [
      { k:'make',  q:'What make is it?', hint:'Start typing the brand, or tap it below.', els:()=>[grp('v-make')], ok:()=>makeOk() },
      { k:'model', q:'What model is it?', hint:'For example Corolla, Ranger or CX-5.', els:()=>[grp('v-model')], ok:()=> val('v-model').length>=2 || need('__','Please type the model.') },
      { k:'year',  q:'What year was it made?', hint:'Tap a year, or type it for an older car. It is on your registration papers.', els:()=>[grp('v-year')], ok:()=>yearOk() },
      { k:'odo',   q:'How many kilometres has it done?', hint:'The number on the dashboard. Close enough is fine for a price.', els:()=>[grp('v-odo')], ok:()=> (val('v-odo')!=='' && parseInt(val('v-odo'),10)>=0) || need('__','Please type the kilometres.') },
      { k:'fueldrive', q:'Fuel and drive type', hint:'Two quick taps. 4WD and AWD cost $110 more.', els:()=>[grp('fuel-opts'), $('drive-group')], skip:isRs, ok:()=> (fuelChosen() || need('__','Please choose the fuel type.')) && (state.driveSet || need('__','Please choose 2WD or 4WD.')) }
    ],
    2: [
      { k:'product', q:'Choose your warranty', hint:'These are the warranties your car can have. Tap one.', els:()=>[$('ps-car'), quote.querySelector('#step-2 .product-sel-grid'), $('roadside-only-note')] },
      { k:'level', q:()=> levelCount() === 1 ? 'Your cover, and for how long?' : 'How much cover, and for how long?', hint:()=> levelHint(), hintHtml:true, els:()=>[$('absolute-duration'), $('totalcover-duration'), $('ev-duration'), $('endurance-duration'), $('endurance-enquiry')] }
    ],
    3: [
      { k:'roadside', q:()=> isRs() ? 'Choose your roadside plan' : 'Add roadside assistance?', hint:()=> isRs() ? 'Compare the two plans, tap one, then choose how many years. Cover starts two working days after you pay.' : '24-hour breakdown help. It starts two working days after you pay.', els:()=>[quote.querySelector('#step-3 .roadside-grid'), $('rs-duration'), $('rs-fine'), quote.querySelector('#step-3 .save-quote')] }
    ],
    4: [
      { k:'you', q:'Who is the cover for?', els:()=>[grp('c-first'), grp('c-last'), grp('c-email'), grp('c-phone'), quote.querySelector('#step-4 .sq-note')],
        ok:()=> need('c-first','Please type your first name.') && need('c-last','Please type your last name.') && (/^\S+@\S+\.\S+$/.test(val('c-email')) || need('__','Please type your email address.')) && need('c-phone','Please type your phone number.') },
      { k:'addr', q:'Where is the vehicle kept?', els:()=>[grp('c-street'), grp('c-company'), grp('c-suburb'), grp('c-postcode'), grp('c-state')],
        ok:()=> streetOk() && need('c-suburb','Please type the suburb.') && (/^\d{4}$/.test(val('c-postcode')) || need('__','Please type a 4-digit postcode.')) && need('c-state','Please choose the state.') },
      { k:'veh', q:'Your vehicle', hint:()=> wsale() ? 'The registration and VIN are on your registration papers.' : '', els:'veh', ok:()=>signupOk(2) },
      { k:'buy', q:'About the purchase', els:'buy', skip:()=>!wsale(), ok:()=>signupOk(3) },
      { k:'six', q:'Before you buy, please confirm', els:'six', skip:()=>!wsale(), ok:()=>signupOk(4) },
      { k:'pay', q:'Check and pay', els:'pay' }
    ]
  };

  // Tag each element with the screen it belongs to; containers on the way up become pass-through paths.
  function tag(card, el, key){
    if(!el || !card.contains(el) || el===card) return;
    el.dataset.sub = key; el.classList.remove('sub-path');
    for(let p = el.parentElement; p && p !== card; p = p.parentElement){ if(!p.dataset.sub) p.classList.add('sub-path'); }
  }
  [1,2,3].forEach(n => { const card = $('step-'+n); SUBS[n].forEach(s => s.els().forEach(e => tag(card, e, s.k))); });
  (function(){
    const card = $('step-4'), wx = $('w-extra');
    SUBS[4].slice(0,2).forEach(s => s.els().forEach(e => tag(card, e, s.k)));
    let big = null, after = false;
    if(wx){
      [...wx.children].forEach(c => { if(!big && c.classList.contains('wo') && !c.classList.contains('form-row') && c.querySelector('.q-item')) big = c; });
      [...wx.children].forEach(c => { if(c === big){ after = true; return; } tag(card, c, after ? 'six' : 'veh'); });
      if(big){ let six = false; [...big.children].forEach(c => { if(c.id === 'q-prefilled' || c.id === 'q-head') six = true; tag(card, c, six ? 'six' : 'buy'); }); }
    }
    let pay = false;
    [...card.children].forEach(c => { if(c === wx){ pay = true; return; } if(pay && !c.classList.contains('wizard-nav')) tag(card, c, 'pay'); });
  })();

  // Level slider: one slider per warranty, built from that warranty's own level buttons (only the levels the car qualifies for).
  const sliders = [];
  ['absolute-duration','totalcover-duration','ev-duration','endurance-duration'].forEach(id => {
    const block = $(id); if(!block) return; const grid = block.querySelector('.level-grid'); if(!grid) return;
    grid.classList.add('has-slider');
    const box = document.createElement('div'); box.className = 'lvs';
    box.innerHTML = '<div class="lvs-name"></div><div class="lvs-limit"></div><div class="lvs-sub">The most the warranty pays for one claim</div><input type="range" min="0" max="0" step="1" value="0" aria-label="Cover level, drag to change"><div class="lvs-stops"></div><div class="lvs-ends"><span>Lower price</span><span>Higher claim limit</span></div><div class="lvs-count"></div>';
    grid.insertAdjacentElement('afterend', box);
    const range = box.querySelector('input');
    const avail = () => [...grid.querySelectorAll('.lv-btn')].filter(b => !b.classList.contains('disabled') && b.style.display !== 'none');
    range.addEventListener('input', () => { const a = avail(); const b = a[+range.value]; if(b) b.click(); box.classList.add('used'); sync(); refreshBar(); });
    box.querySelector('.lvs-stops').addEventListener('click', e => { const st = e.target.closest('.lvs-stop'); if(!st) return; const b = avail()[+st.dataset.i]; if(b) b.click(); box.classList.add('used'); sync(); refreshBar(); });
    function sync(){
      const a = avail(); let i = a.findIndex(b => b.classList.contains('selected')); if(i < 0) i = a.length - 1;
      range.max = Math.max(0, a.length - 1); range.value = Math.max(0, i);
      range.style.setProperty('--p', (a.length > 1 ? 100 * i / (a.length - 1) : 0) + '%');
      const tl = c => b => { const e = b.querySelector(c); return e ? e.textContent.replace(/\s+/g,' ').trim() : ''; };
      box.querySelector('.lvs-stops').style.display = a.length > 1 ? '' : 'none';
      box.querySelector('.lvs-stops').innerHTML = a.map((b, k) => '<button type="button" class="lvs-stop' + (k === i ? ' on' : '') + '" data-i="' + k + '"><span>' + tl('.lv-name')(b) + '</span><b>' + tl('.lv-limit')(b).replace('/claim','') + '</b></button>').join('');
      const multi = a.length > 1; range.style.display = multi ? '' : 'none'; box.querySelector('.lvs-ends').style.display = multi ? '' : 'none';
      const b = a[i]; box.style.display = b ? '' : 'none'; if(!b) return;
      const t = c => { const e = b.querySelector(c); return e ? e.textContent.replace(/\s+/g,' ').trim() : ''; };
      box.querySelector('.lvs-name').textContent = t('.lv-name');
      box.querySelector('.lvs-limit').textContent = t('.lv-limit').replace('/claim',' per claim');
      box.querySelector('.lvs-count').textContent = multi ? '' : 'This is the only level this car qualifies for';
      range.setAttribute('aria-valuetext', t('.lv-name') + ', ' + t('.lv-limit'));
    }
    sliders.push({ sync, box });
  });

  let pos = 0, dir = 1;
  // The first screen of the path: roadside only starts at the plan (step 3), everything else at step 1.
  const atStart = () => pos === 0 && curStep === (isRs() ? 3 : 1);
  const list = () => (SUBS[curStep] || []).filter(s => !s.skip || !s.skip());
  const cbOpen = () => { const c = $('step-callback'); return !!c && c.style.display === 'block'; };
  const isOpen = () => document.body.classList.contains('app-on');
  const txt = v => typeof v === 'function' ? v() : (v || '');

  function refreshBar(){
    const price = $('app-price'); if(!price) return;
    let show = !cbOpen() && (isRs() || curStep > 2 || (curStep === 2 && (list()[pos]||{}).k === 'level') || (curStep === 3));
    let total = 0; try{ total = calcTotal().total; }catch(e){}
    price.innerHTML = (show && total > 0) ? '<b>$' + Number(total).toLocaleString('en-AU') + '</b>Total, including GST' : '';
    sliders.forEach(x => x.sync());
  }
  function render(){
    if(!isOpen()) return;
    say('');
    const cb = cbOpen(), cbCard = $('step-callback');
    if(cbCard) cbCard.classList.toggle('sub-all', true);
    const L = list(); if(pos >= L.length) pos = L.length - 1; if(pos < 0) pos = 0;
    const s = L[pos] || {};
    if(!cb){
      const card = $('step-'+curStep);
      card && card.querySelectorAll('[data-sub]').forEach(e => e.classList.toggle('sub-on', e.dataset.sub === s.k));
      document.body.dataset.screen = s.k;
      $('app-q').textContent = txt(s.q);
      if(s.hintHtml) $('app-hint').innerHTML = txt(s.hint); else $('app-hint').textContent = txt(s.hint);
      if(s.k === 'make'){ $('mk-q').value = $('v-make').value ? pretty($('v-make').value) : $('mk-q').value; mkRender(); }
      if(s.k === 'year'){ const v = $('v-year').value; if(v) $('yr-q').value = v; yrMark(); }
    } else {
      const lab = (typeof CAT_LABELS!=='undefined' && CAT_LABELS[callbackSource]) || '';
      $('app-q').textContent = lab ? lab.replace(' Warranty',' warranty') + ' quote' : 'We will call you';
      $('app-hint').textContent = '';
    }
    // progress across the whole path
    let done = 0, all = 0;
    const order = isRs() ? [3,1,4] : [1,2,3,4], ci = order.indexOf(curStep);
    order.forEach((n, i) => { const c = SUBS[n].filter(x => !x.skip || !x.skip()).length; all += c; if(i < ci) done += c; else if(i === ci) done += pos; });
    const pct = cb ? 100 : Math.round(100 * (done + 1) / Math.max(1, all));
    $('app-steps').textContent = cb ? '' : 'Question ' + Math.min(done + 1, all) + ' of ' + all;
    $('app-prog-i').style.width = pct + '%'; top.querySelector('.app-prog').setAttribute('aria-valuenow', pct);
    $('app-next').style.display = (cb || s.k === 'pay') ? 'none' : '';
    $('app-next').textContent = (curStep === 3 || (curStep === 2 && s.k === 'level')) ? 'Continue' : 'Next';
    bar.style.display = (cb) ? 'none' : '';
    refreshBar();
    wrap.scrollTop = 0;
    if(!cb && window.mdsTrack) window.mdsTrack('quote_screen', { screen: curStep + '_' + s.k });
    if(!cb && (s.k === 'model' || s.k === 'odo' || s.k === 'you')){ const f = $('step-'+curStep).querySelector('.sub-on input:not([type=hidden])'); f && setTimeout(()=>f.focus({preventScroll:true}), 60); }
  }
  function firstError(){
    const card = $('step-'+curStep); if(!card) return;
    const bad = card.querySelector('[aria-invalid="true"], .ferr'); if(!bad) return;
    const host = bad.closest('[data-sub]'); if(!host) return;
    const i = list().findIndex(s => s.k === host.dataset.sub); if(i >= 0){ pos = i; render(); }
  }
  function next(){
    if(cbOpen()) return;
    const L = list(), s = L[pos]; if(!s) return;
    say(''); if(s.ok && !s.ok()) return;
    if(pos + 1 < L.length){ pos++; render(); return; }
    const before = curStep; dir = 1; goStep(curStep + 1);
    if(curStep === before) firstError();
  }
  function back(){
    if(cbOpen() || atStart()) return closeApp();
    say(''); stepBack();
  }
  function stepBack(){
    if(pos > 0){ pos--; render(); return; }
    dir = -1; goStep(isRs() && curStep === 1 ? 3 : curStep - 1);
  }
  // The phone's own Back button steps back one screen instead of leaving the site (and losing the quote).
  let sentinel = false;
  const pushSentinel = () => { try{ history.pushState({ mdsQuote:1 }, '', location.href); sentinel = true; }catch(e){} };
  window.addEventListener('popstate', () => {
    if(!sentinel) return; sentinel = false;
    if(!isOpen()) return;
    if(cbOpen() || atStart()){ closeApp(true); return; }
    stepBack(); pushSentinel();
  });
  const hasProgress = () => !!(val('v-make') || curStep > 1);
  function showResume(){
    const r = $('app-resume'); if(!r) return;
    const bits = [val('v-year'), val('v-make') && pretty(val('v-make')), val('v-model')].filter(Boolean).join(' ');
    r.querySelector('.rs-car').textContent = bits ? 'Your ' + bits + ' quote is saved.' : 'Your quote is saved.';
    r.hidden = false; r.querySelector('#rs-go').focus({preventScroll:true});
  }
  const resume = document.createElement('div'); resume.id = 'app-resume'; resume.hidden = true; resume.setAttribute('role','dialog'); resume.setAttribute('aria-label','Continue your quote');
  resume.innerHTML = '<div class="rs-card"><h3>Carry on where you left off?</h3><p class="rs-car"></p><button type="button" class="btn btn-primary btn-lg" id="rs-go">Continue my quote</button><button type="button" class="btn btn-outline btn-lg" id="rs-new">Start again</button></div>';
  quote.appendChild(resume);
  resume.querySelector('#rs-go').addEventListener('click', () => { resume.hidden = true; });
  resume.querySelector('#rs-new').addEventListener('click', () => { try{ history.replaceState(null, '', location.pathname + '#quote'); }catch(e){} location.reload(); });
  function openApp(){
    const reopen = !isOpen() && hasProgress() && !cbOpen();
    document.body.classList.add('app-on'); render();
    if(!sentinel) pushSentinel();
    if(reopen && !openApp.fresh) showResume();
    openApp.fresh = false;
    const q = $('app-q'); q && q.focus({preventScroll:true});
  }
  openApp.fresh = true;
  function closeApp(fromPop){
    document.body.classList.remove('app-on'); resume.hidden = true;
    if(cbOpen()){ const c = $('step-callback'); c.style.display = 'none'; $('step-'+curStep).style.display = 'block'; }
    if(sentinel && fromPop !== true){ sentinel = false; try{ history.back(); }catch(e){} }
    window.scrollTo(0,0);
  }

  // Hook the existing entry points and step changes
  const _go = goStep;
  goStep = function(n){
    const prev = curStep, cbWas = cbOpen();
    if(cbWas){ $('step-callback').style.display = 'none'; }
    _go(n);
    if(cbWas){ const c = $('step-'+curStep); if(c) c.style.display = 'block'; }
    if(curStep !== prev) pos = dir < 0 ? list().length - 1 : 0;
    dir = 1; render();
  };
  const _sw = startWarranty; startWarranty = function(){
    // Re-opening a half-finished quote keeps it where it was and offers Continue or Start again.
    if(!isOpen() && !cbOpen() && hasProgress() && state.product !== 'roadside'){ openApp(); return; }
    _sw(); if(curStep === 1 && !$('v-make').value) pos = 0; openApp();
  };
  const _sr = startRoadsideOnly; startRoadsideOnly = function(){ _sr(); pos = 0; openApp(); };
  const _cb = showCallback; showCallback = function(from){ _cb(from); openApp(); };

  $('app-hint').addEventListener('click', e => {
    if(!e.target.closest('#app-higher')) return; e.preventDefault();
    showCallback('limit');
    const n = $('cb-notes'); if(n && !n.value) n.value = 'Asking about a higher claim limit. ' + [val('v-year'), val('v-make'), val('v-model')].join(' ').trim() + ', ' + val('v-odo') + ' km.';
  });
  $('app-next').addEventListener('click', next);
  $('app-back').addEventListener('click', back);
  $('app-x').addEventListener('click', closeApp);
  $('app-help').addEventListener('click', () => { const c = document.querySelector('.mdsc-btn'); if(c) c.click(); else location.href = 'tel:0485007300'; });
  quote.addEventListener('keydown', e => { if(e.key === 'Enter' && !cbOpen() && e.target.matches('input:not([type=checkbox]):not([type=radio]):not([type=file])') && (list()[pos]||{}).k !== 'pay'){ e.preventDefault(); next(); } });
  quote.addEventListener('click', () => setTimeout(refreshBar, 0));
  quote.addEventListener('change', () => setTimeout(refreshBar, 0));
  // Tap-to-advance on the screens where one tap is the whole answer
  const cur = k => isOpen() && !cbOpen() && (list()[pos]||{}).k === k;
  const later = () => setTimeout(next, 160);
  $('v-make').addEventListener('change', () => { if(cur('make') && $('v-make').value) later(); });
  $('v-year').addEventListener('change', () => { if(cur('year') && $('v-year').value) later(); });
  quote.querySelectorAll('.fuel-opt').forEach(b => b.addEventListener('click', () => { if(cur('fueldrive') && fuelChosen() && state.driveSet) later(); }));
  quote.querySelectorAll('.drive-btn').forEach(b => b.addEventListener('click', () => { if(cur('fueldrive') && fuelChosen() && state.driveSet) later(); }));
  quote.querySelectorAll('#step-2 .product-sel').forEach(b => b.addEventListener('click', () => { if(cur('product')) later(); }));
  quote.querySelectorAll('#step-3 .roadside-opt').forEach(b => b.addEventListener('click', () => { if(cur('roadside') && !isRs()) later(); }));
  const mm = $('v-model-menu'); mm && mm.addEventListener('click', () => { if(cur('model')) setTimeout(()=>{ if(val('v-model').length>=2) next(); }, 200); });

  // Links to the quote from this and other pages
  function fromHash(){ if(/^#quote/.test(location.hash) && !isOpen()){ if(cbOpen()) openApp(); else startWarranty(); } }
  window.addEventListener('hashchange', fromHash);
  document.addEventListener('click', e => { const a = e.target.closest('a[href="#quote"]'); if(a && !a.getAttribute('onclick')){ e.preventDefault(); startWarranty(); } });
  if(cbOpen()) openApp(); else if(/^#quote/.test(location.hash) || /[?&]start=/.test(location.href)) openApp();
  window.mdsScreens = { open: openApp, close: closeApp, next, back };
  // A link to a section that sits inside a closed fold opens that fold first.
  function openFold(){ const id = location.hash.slice(1).split('?')[0]; if(!id || id==='quote') return; const t = document.getElementById(id); const d = t && t.closest('details'); if(d && !d.open){ d.open = true; t.scrollIntoView(); } }
  window.addEventListener('hashchange', openFold); openFold();
})();
