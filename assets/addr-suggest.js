/* Suburb, postcode and state suggestions for address forms.
   Type a suburb (or a postcode) and pick from the list: suburb, postcode and state are filled together.
   Data: /assets/au-suburbs.txt (Australian delivery-area localities), fetched once, only when a field is first used. */
(function(){
  if(window.MDSAddr) return;
  var DATA = null, loading = null;
  function load(){
    if(DATA) return Promise.resolve(DATA);
    if(loading) return loading;
    loading = fetch('/assets/au-suburbs.txt?v=20261220b').then(function(r){ if(!r.ok) throw 0; return r.text(); }).then(function(t){
      DATA = t.split('\n').map(function(l){ var p = l.split('|'); return { n: p[0], p: p[1], s: p[2] }; }).filter(function(x){ return x.s; });
      return DATA;
    }).catch(function(){ loading = null; return []; });
    return loading;
  }
  function title(s){ return s.toLowerCase().replace(/(^|[\s\-'(])([a-z])/g, function(m, a, b){ return a + b.toUpperCase(); }).replace(/\bMc([a-z])/g, function(m, a){ return 'Mc' + a.toUpperCase(); }); }
  function find(q){
    q = q.trim().toUpperCase(); if(!DATA || q.length < 2) return [];
    var out = [], i, x;
    if(/^\d{2,4}$/.test(q)){ for(i = 0; i < DATA.length && out.length < 8; i++){ x = DATA[i]; if(x.p.indexOf(q) === 0) out.push(x); } return out; }
    var m = q.match(/^(.*?)[\s,]+(\d{1,4})$/), pc = '';
    if(m){ q = m[1].trim(); pc = m[2]; }
    for(i = 0; i < DATA.length && out.length < 8; i++){ x = DATA[i]; if(x.n.indexOf(q) === 0 && (!pc || x.p.indexOf(pc) === 0)) out.push(x); }
    if(out.length < 8) for(i = 0; i < DATA.length && out.length < 8; i++){ x = DATA[i]; if(x.n.indexOf(' ' + q) > 0 && (!pc || x.p.indexOf(pc) === 0) && out.indexOf(x) < 0) out.push(x); }
    return out;
  }
  function css(){
    if(document.getElementById('mds-addr-css')) return;
    var s = document.createElement('style'); s.id = 'mds-addr-css';
    s.textContent = '.mds-sg-wrap{position:relative}.mds-sg{position:absolute;left:0;right:0;top:100%;z-index:60;margin:4px 0 0;padding:4px;list-style:none;background:#fff;border:1px solid #CBD5E1;border-radius:12px;box-shadow:0 12px 28px rgba(15,30,61,.16);max-height:264px;overflow:auto}'
      + '.mds-sg li{display:flex;justify-content:space-between;gap:12px;align-items:center;min-height:46px;padding:8px 12px;border-radius:8px;font-size:16px;font-weight:600;color:#0F1E3D;cursor:pointer}'
      + '.mds-sg li span{font-weight:500;font-size:14px;color:#475569;white-space:nowrap}.mds-sg li.on,.mds-sg li:hover{background:#FFF4EC}'
      + '.mds-sg-tip{margin:6px 0 0;font-size:13.5px;color:#475569}';
    document.head.appendChild(s);
  }
  function attach(sub, pc, st){
    if(!sub || sub.dataset.mdsAddr) return; sub.dataset.mdsAddr = '1'; css();
    var wrap = sub.parentNode; wrap.classList.add('mds-sg-wrap');
    var list = document.createElement('ul'); list.className = 'mds-sg'; list.setAttribute('role', 'listbox'); list.style.display = 'none'; wrap.appendChild(list);
    sub.setAttribute('autocomplete', 'off'); sub.setAttribute('role', 'combobox'); sub.setAttribute('aria-autocomplete', 'list'); sub.setAttribute('aria-expanded', 'false');
    var items = [], on = -1;
    function close(){ list.style.display = 'none'; sub.setAttribute('aria-expanded', 'false'); on = -1; }
    function pick(x){
      sub.value = title(x.n); if(pc) pc.value = x.p; if(st) st.value = x.s;
      [sub, pc, st].forEach(function(e){ if(e){ e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); } });
      close();
    }
    function render(q){
      items = find(q); list.innerHTML = '';
      if(!items.length){ close(); return; }
      items.forEach(function(x, i){
        var li = document.createElement('li'); li.setAttribute('role', 'option');
        li.appendChild(document.createTextNode(title(x.n)));
        var sp = document.createElement('span'); sp.textContent = x.s + ' ' + x.p; li.appendChild(sp);
        li.addEventListener('mousedown', function(e){ e.preventDefault(); pick(x); });
        li.addEventListener('touchend', function(e){ e.preventDefault(); pick(x); });
        list.appendChild(li);
      });
      list.style.display = 'block'; sub.setAttribute('aria-expanded', 'true'); on = -1;
    }
    function hi(){ [].forEach.call(list.children, function(li, i){ li.classList.toggle('on', i === on); if(i === on) li.scrollIntoView({ block: 'nearest' }); }); }
    sub.addEventListener('focus', function(){ load(); });
    sub.addEventListener('input', function(e){ if(e.isTrusted === false) return; var q = sub.value; load().then(function(){ if(document.activeElement === sub && sub.value === q) render(q); }); });
    sub.addEventListener('keydown', function(e){
      if(list.style.display === 'none') return;
      if(e.key === 'ArrowDown'){ on = Math.min(items.length - 1, on + 1); hi(); e.preventDefault(); }
      else if(e.key === 'ArrowUp'){ on = Math.max(0, on - 1); hi(); e.preventDefault(); }
      else if(e.key === 'Enter' && items.length){ pick(items[on < 0 ? 0 : on]); e.preventDefault(); e.stopPropagation(); }
      else if(e.key === 'Escape'){ close(); }
    });
    sub.addEventListener('blur', function(){ setTimeout(close, 150); });
    if(pc){
      pc.addEventListener('focus', function(){ load(); });
      pc.addEventListener('input', function(e){
        if(e.isTrusted === false || !/^\d{4}$/.test(pc.value)) return;
        var v = pc.value;
        load().then(function(d){
          if(pc.value !== v) return;
          var m = d.filter(function(x){ return x.p === v; }); if(!m.length) return;
          var states = m.map(function(x){ return x.s; }).filter(function(s, i, a){ return a.indexOf(s) === i; });
          if(st && states.length === 1 && !st.value){ st.value = states[0]; st.dispatchEvent(new Event('change', { bubbles: true })); }
          if(!sub.value.trim() && m.length === 1) pick(m[0]);
        });
      });
    }
  }
  window.MDSAddr = { attach: attach, load: load };
  function auto(){ var g = function(i){ return document.getElementById(i); }; if(g('c-suburb')) attach(g('c-suburb'), g('c-postcode'), g('c-state')); }
  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', auto); else auto();
})();
