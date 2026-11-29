<section class="tq" id="truck-price" aria-labelledby="tq-title">
  <h2 id="tq-title">See your truck price</h2>
  <p class="tq-sub">Three answers. No contact details needed to see the price.</p>
  <div class="tq-q">
    <p class="tq-lab" id="tq-gvm-lab">1. How heavy is the truck? <span>GVM is on the compliance plate and the registration papers.</span></p>
    <div class="tq-opts" role="radiogroup" aria-labelledby="tq-gvm-lab">
      <button type="button" role="radio" aria-checked="false" data-gvm="0"><b>Medium</b><span>4,000 to 16,500 kg</span></button>
      <button type="button" role="radio" aria-checked="false" data-gvm="1"><b>Heavy</b><span>16,501 to 22,500 kg</span></button>
      <button type="button" role="radio" aria-checked="false" data-gvm="2"><b>Prime mover</b><span>22,501 kg and above</span></button>
    </div>
  </div>
  <div class="tq-row">
    <div class="tq-q"><label class="tq-lab" for="tq-year">2. What year was it made?</label><select id="tq-year"><option value="">Choose the year</option></select></div>
    <div class="tq-q"><label class="tq-lab" for="tq-km">3. How many kilometres has it done?</label><input id="tq-km" type="number" inputmode="numeric" min="0" max="3000000" placeholder="For example 420000"></div>
  </div>
  <div id="tq-out" hidden>
    <p class="tq-fit" id="tq-fit" aria-live="polite"></p>
    <div id="tq-pick">
      <p class="tq-lab" id="tq-lvl-lab">Cover level <span>The most the warranty can pay for one engine, gearbox or differential claim.</span></p>
      <div class="tq-opts" id="tq-levels" role="radiogroup" aria-labelledby="tq-lvl-lab"></div>
      <p class="tq-lab" id="tq-term-lab">How long?</p>
      <div class="tq-opts tq-terms" id="tq-terms" role="radiogroup" aria-labelledby="tq-term-lab">
        <button type="button" role="radio" aria-checked="false" data-term="0"><b>6 months</b></button>
        <button type="button" role="radio" aria-checked="true" data-term="1"><b>12 months</b></button>
        <button type="button" role="radio" aria-checked="false" data-term="2"><b>24 months</b></button>
      </div>
      <div class="tq-price"><div><span id="tq-desc"></span><b id="tq-total"></b><small>Total, including GST. This is the price in the PDS.</small></div>
        <a class="btn btn-primary btn-lg" id="tq-go" href="/?callback=truck#quote">Request this warranty</a></div>
      <p class="tq-note">We call you back within one business day, confirm the truck's details against the limits, and send you the <a href="__PDS__">Truck Warranty PDS</a> before you pay. Nothing is charged on this page.</p>
    </div>
  </div>
</section>
<script>
(function(){
  // Retail prices from the Truck Warranty PDS V3.2 (including GST). PRICE[level][term][gvm band].
  var PRICE = [[[2500,2857,3214],[3303,3660,4017],[4910,6071,6517]],[[4107,4464,4732],[5892,6250,6517],[9464,10178,10696]],[[5535,5892,6071],[7678,8035,8303],[12946,13660,14151]]];
  var LIMIT = [{y:15,km:800000,cap:5000},{y:12,km:650000,cap:10000},{y:10,km:500000,cap:20000}];
  var BAND = ['Medium','Heavy','Prime mover'], TERM = ['6 months','12 months','24 months'];
  var el = function(id){ return document.getElementById(id); }, root = el('truck-price'); if(!root) return;
  var s = { gvm:null, level:null, term:1 }, now = new Date().getFullYear(), ys = el('tq-year');
  for(var y = now; y >= now - 20; y--){ var o = document.createElement('option'); o.value = y; o.textContent = y; ys.appendChild(o); }
  var older = document.createElement('option'); older.value = now - 21; older.textContent = (now - 21) + ' or older'; ys.appendChild(older);
  function money(n){ return '$' + n.toLocaleString('en-AU'); }
  function eligible(){ var yr = parseInt(ys.value,10), km = parseInt(el('tq-km').value,10), age = now - yr; return LIMIT.map(function(L){ return age <= L.y && km <= L.km; }); }
  function render(){
    var ready = s.gvm !== null && ys.value && el('tq-km').value !== '' && parseInt(el('tq-km').value,10) >= 0;
    el('tq-out').hidden = !ready; if(!ready) return;
    var ok = eligible(), n = ok.filter(Boolean).length, box = el('tq-levels'); box.innerHTML = '';
    el('tq-pick').hidden = n === 0;
    el('tq-fit').textContent = n === 0 ? 'This truck is over the age or kilometre limit for all three levels (15 years or 800,000 km), so we cannot offer this warranty for it.'
      : 'This truck qualifies for ' + n + ' of the 3 levels.';
    if(n === 0) return;
    if(s.level === null || !ok[s.level]) s.level = ok.lastIndexOf(true);
    ok.forEach(function(v, i){ if(!v) return;
      var b = document.createElement('button'); b.type = 'button'; b.setAttribute('role','radio'); b.setAttribute('aria-checked', i === s.level ? 'true' : 'false');
      b.innerHTML = '<b>Level ' + (i+1) + '</b><span>Up to ' + money(LIMIT[i].cap) + ' per claim</span>';
      b.addEventListener('click', function(){ s.level = i; render(); }); box.appendChild(b); });
    [].forEach.call(el('tq-terms').children, function(b){ b.setAttribute('aria-checked', +b.dataset.term === s.term ? 'true' : 'false'); });
    var p = PRICE[s.level][s.term][s.gvm];
    el('tq-total').textContent = money(p);
    el('tq-desc').textContent = 'Level ' + (s.level+1) + ', ' + TERM[s.term] + ', ' + BAND[s.gvm].toLowerCase();
    var sel = 'Truck: ' + BAND[s.gvm] + ' GVM, ' + ys.options[ys.selectedIndex].textContent + ', ' + parseInt(el('tq-km').value,10).toLocaleString('en-AU') + ' km, Level ' + (s.level+1) + ', ' + TERM[s.term];
    el('tq-go').href = '/?callback=truck&sel=' + encodeURIComponent(sel) + '&val=' + p + '#quote';
  }
  [].forEach.call(root.querySelectorAll('[data-gvm]'), function(b){ b.addEventListener('click', function(){ s.gvm = +b.dataset.gvm;
    [].forEach.call(root.querySelectorAll('[data-gvm]'), function(x){ x.setAttribute('aria-checked', x === b ? 'true' : 'false'); }); render(); }); });
  [].forEach.call(el('tq-terms').children, function(b){ b.addEventListener('click', function(){ s.term = +b.dataset.term; render(); }); });
  ys.addEventListener('change', render); el('tq-km').addEventListener('input', render);
  el('tq-go').addEventListener('click', function(){ if(window.gtag) gtag('event','truck_price_request',{ value: PRICE[s.level][s.term][s.gvm], currency:'AUD' }); });
})();
</script>
