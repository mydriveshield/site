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
  top.innerHTML = '<button type="button" id="app-back" aria-label="Back">&lsaquo;</button><div class="app-prog" role="progressbar" aria-label="Progress" aria-valuemin="0" aria-valuemax="100"><i id="app-prog-i"></i></div><button type="button" id="app-help" aria-label="Ask a question">?</button><button type="button" id="app-x" aria-label="Close and return to the home page">&times;</button>';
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

  const SUBS = {
    1: [
      { k:'make',  q:'What make is it?', hint:'The brand, for example Toyota, Ford or Mazda.', els:()=>[grp('v-make')], ok:()=>need('v-make','Please choose the make.') },
      { k:'model', q:'What model is it?', hint:'For example Corolla, Ranger or CX-5.', els:()=>[grp('v-model')], ok:()=> val('v-model').length>=2 || need('__','Please type the model.') },
      { k:'year',  q:'What year was it made?', hint:'It is on your registration papers.', els:()=>[grp('v-year')], ok:()=>need('v-year','Please choose the year.') },
      { k:'odo',   q:'How many kilometres has it done?', hint:'The number on the dashboard. Close enough is fine for a price.', els:()=>[grp('v-odo')], ok:()=> (val('v-odo')!=='' && parseInt(val('v-odo'),10)>=0) || need('__','Please type the kilometres.') },
      { k:'fuel',  q:'What does it run on?', els:()=>[grp('fuel-opts')], skip:isRs, ok:()=> fuelChosen() || need('__','Please choose one.') },
      { k:'drive', q:'Is it 2WD or 4WD?', hint:'4WD and AWD cost $110 more.', els:()=>[$('drive-group')], skip:isRs, ok:()=> state.driveSet || need('__','Please choose one.') }
    ],
    2: [
      { k:'product', q:'Choose your warranty', hint:'These are the warranties your car can have. Tap one.', els:()=>[$('ps-car'), quote.querySelector('#step-2 .product-sel-grid'), $('roadside-only-note')] },
      { k:'level', q:'How much cover, and for how long?', hint:'Slide to change the most the warranty pays for one claim. Your price is at the bottom.', els:()=>[$('absolute-duration'), $('totalcover-duration'), $('ev-duration'), $('endurance-duration'), $('endurance-enquiry')] }
    ],
    3: [
      { k:'roadside', q:()=> isRs() ? 'Choose your roadside plan' : 'Add roadside assistance?', hint:'24-hour breakdown help. It starts two working days after you pay.', els:()=>[quote.querySelector('#step-3 .roadside-grid'), $('rs-duration')] }
    ],
    4: [
      { k:'you', q:'Who is the cover for?', els:()=>[grp('c-first'), grp('c-last'), grp('c-email'), grp('c-phone')],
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
    box.innerHTML = '<div class="lvs-name"></div><div class="lvs-limit"></div><div class="lvs-sub">The most the warranty pays for one claim</div><input type="range" min="0" max="0" step="1" value="0" aria-label="Cover level"><div class="lvs-ends"><span>Lower price</span><span>Higher claim limit</span></div><div class="lvs-count"></div>';
    grid.insertAdjacentElement('afterend', box);
    const range = box.querySelector('input');
    const avail = () => [...grid.querySelectorAll('.lv-btn')].filter(b => !b.classList.contains('disabled') && b.style.display !== 'none');
    range.addEventListener('input', () => { const a = avail(); const b = a[+range.value]; if(b) b.click(); sync(); refreshBar(); });
    function sync(){
      const a = avail(); let i = a.findIndex(b => b.classList.contains('selected')); if(i < 0) i = a.length - 1;
      range.max = Math.max(0, a.length - 1); range.value = Math.max(0, i);
      const multi = a.length > 1; range.style.display = multi ? '' : 'none'; box.querySelector('.lvs-ends').style.display = multi ? '' : 'none';
      const b = a[i]; box.style.display = b ? '' : 'none'; if(!b) return;
      const t = c => { const e = b.querySelector(c); return e ? e.textContent.replace(/\s+/g,' ').trim() : ''; };
      box.querySelector('.lvs-name').textContent = t('.lv-name');
      box.querySelector('.lvs-limit').textContent = t('.lv-limit').replace('/claim',' per claim');
      box.querySelector('.lvs-count').textContent = multi ? ('Choice ' + (i+1) + ' of ' + a.length + ' for this car') : 'This is the level this car qualifies for';
      range.setAttribute('aria-valuetext', t('.lv-name') + ', ' + t('.lv-limit'));
    }
    sliders.push(sync);
  });

  let pos = 0, dir = 1;
  const list = () => (SUBS[curStep] || []).filter(s => !s.skip || !s.skip());
  const cbOpen = () => { const c = $('step-callback'); return !!c && c.style.display === 'block'; };
  const isOpen = () => document.body.classList.contains('app-on');
  const txt = v => typeof v === 'function' ? v() : (v || '');

  function refreshBar(){
    const price = $('app-price'); if(!price) return;
    let show = !cbOpen() && (curStep > 2 || (curStep === 2 && (list()[pos]||{}).k === 'level') || (curStep === 3));
    let total = 0; try{ total = calcTotal().total; }catch(e){}
    price.innerHTML = (show && total > 0) ? '<b>$' + Number(total).toLocaleString('en-AU') + '</b>Total, including GST' : '';
    sliders.forEach(f => f());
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
      $('app-q').textContent = txt(s.q); $('app-hint').textContent = txt(s.hint);
    } else {
      const lab = (typeof CAT_LABELS!=='undefined' && CAT_LABELS[callbackSource]) || '';
      $('app-q').textContent = lab ? lab.replace(' Warranty',' warranty') + ' quote' : 'We will call you';
      $('app-hint').textContent = '';
    }
    // progress across the whole path
    let done = 0, all = 0;
    [1,2,3,4].forEach(n => { if(n === 2 && isRs()) return; const c = SUBS[n].filter(x => !x.skip || !x.skip()).length; all += c; if(n < curStep) done += c; else if(n === curStep) done += pos; });
    const pct = cb ? 100 : Math.round(100 * (done + 1) / Math.max(1, all));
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
    if(cbOpen() || (curStep === 1 && pos === 0)) return closeApp();
    if(pos > 0){ pos--; render(); return; }
    dir = -1; goStep(curStep - 1);
  }
  function openApp(){ document.body.classList.add('app-on'); render(); const q = $('app-q'); q && q.focus({preventScroll:true}); }
  function closeApp(){
    document.body.classList.remove('app-on');
    if(cbOpen()){ const c = $('step-callback'); c.style.display = 'none'; $('step-'+curStep).style.display = 'block'; }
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
  const _sw = startWarranty; startWarranty = function(){ _sw(); if(curStep === 1 && !$('v-make').value) pos = 0; openApp(); };
  const _sr = startRoadsideOnly; startRoadsideOnly = function(){ _sr(); pos = 0; openApp(); };
  const _cb = showCallback; showCallback = function(from){ _cb(from); openApp(); };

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
  quote.querySelectorAll('.fuel-opt').forEach(b => b.addEventListener('click', () => { if(cur('fuel')) later(); }));
  quote.querySelectorAll('.drive-btn').forEach(b => b.addEventListener('click', () => { if(cur('drive')) later(); }));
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
