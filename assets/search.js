// Site search. The index (/assets/search-index.json) is rebuilt by tools/build-pages.py.
(function(){
  var q=document.getElementById('sr-q'),list=document.getElementById('sr-list'),status=document.getElementById('sr-status'),idx=null;
  if(!q) return;
  var STOP={the:1,a:1,an:1,and:1,or:1,of:1,to:1,in:1,is:1,my:1,for:1,on:1,do:1,i:1,it:1,can:1,what:1,how:1};
  function esc(s){return String(s).replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]})}
  function words(s){return s.toLowerCase().split(/[^a-z0-9$]+/).filter(function(w){return w && (w.length>1||/\d/.test(w))})}
  function snippet(t,ws){
    var low=t.toLowerCase(),at=-1;
    for(var i=0;i<ws.length&&at<0;i++) at=low.indexOf(ws[i]);
    var a=Math.max(0,at-70),s=(a>0?'…':'')+t.slice(a,a+210)+(a+210<t.length?'…':'');
    s=esc(s);
    ws.forEach(function(w){s=s.replace(new RegExp('('+w.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+')','ig'),'<mark>$1</mark>')});
    return s;
  }
  function run(){
    var raw=q.value.trim(),ws=words(raw).filter(function(w){return !STOP[w]});
    if(!ws.length){list.innerHTML='';status.textContent=raw?'Try a longer word.':'Type a word above. Results appear as you type.';return;}
    var res=[];
    idx.forEach(function(e){
      var h=e.h.toLowerCase(),p=e.p.toLowerCase(),t=e.t.toLowerCase(),score=0,ok=true;
      ws.forEach(function(w){
        var s=0; if(h.indexOf(w)>=0) s+=8; if(p.indexOf(w)>=0) s+=4;
        var n=t.split(w).length-1; if(n) s+=Math.min(n,5);
        if(!s) ok=false; score+=s;
      });
      if(ok) res.push([score,e]);
    });
    res.sort(function(a,b){return b[0]-a[0]});
    var seen={},out=[];
    res.forEach(function(r){var k=r[1].u; if(!seen[k]&&out.length<20){seen[k]=1;out.push(r[1])}});
    status.textContent=out.length?(res.length>20?'Top 20 results':out.length+(out.length===1?' result':' results'))+' for "'+raw+'"':'Nothing found for "'+raw+'". Try one word, or call 0485 007 300.';
    list.innerHTML=out.map(function(e){
      return '<li><a href="'+esc(e.u)+'">'+esc(e.h)+'</a>'+(e.h!==e.p?'<span class="sr-page">'+esc(e.p)+'</span>':'')+'<p>'+snippet(e.t,ws)+'</p></li>';
    }).join('');
    try{history.replaceState(null,'','/search/'+(raw?'?q='+encodeURIComponent(raw):''))}catch(e){}
  }
  var m=location.search.match(/[?&]q=([^&]*)/); if(m) q.value=decodeURIComponent(m[1].replace(/\+/g,' '));
  status.textContent='Loading…';
  fetch('/assets/search-index.json').then(function(r){return r.json()}).then(function(d){idx=d;q.addEventListener('input',run);run();})
    .catch(function(){status.textContent='Search could not load. Please try again, or call 0485 007 300.'});
})();
