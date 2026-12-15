#!/usr/bin/env python3
"""Builds /documents/ and /search/ from the contact page shell, then the search index.
Run from the repo root after any page text changes:  python3 tools/build-pages.py
To add a product document: add a row to DOCS below, put the PDF in /docs/, run this script."""
import re, json, glob, html, os

# group, product name, plain label, document code and version, file, size note
DOCS = [
  ('Car warranty', 'Absolute Warranty',    'All factory-covered parts',              'IABSI V3.5', 'integrity-absolute-warranty-pds-v3.5.pdf'),
  ('Car warranty', 'Total Cover Warranty', 'Factory-covered parts + hybrid system',  'IITOC V1.2', 'integrity-total-cover-warranty-pds-v1.2.pdf'),
  ('Car warranty', 'EV Warranty',          'EV and hybrid parts + battery',          'IEVWI V1.1', 'integrity-ev-warranty-pds-v1.1.pdf'),
  ('Car warranty', 'Endurance Warranty',   '20 key parts',                           'IENDI V2.2', 'integrity-endurance-warranty-pds-v2.2.pdf'),
  ('Caravan',   'Caravan Warranty',   'Caravans',                      'IVANI V2.2', 'integrity-caravan-warranty-pds-v2.2.pdf'),
  ('Motorhome', 'Motorhome Warranty', 'Motorhomes',                    'IHOMI V2.2', 'integrity-motorhome-warranty-pds-v2.2.pdf'),
  ('Motorbike', 'Motorbike Warranty', 'Motorbikes',                    'IBIKI V2.2', 'integrity-motorbike-warranty-pds-v2.2.pdf'),
  ('Boat',      'Marine Warranty',    'Boats',                         'IMARI V2.2', 'integrity-marine-warranty-pds-v2.2.pdf'),
  ('Jet ski',   'Jetski Warranty',    'Jet skis',                      'IJETI V2.2', 'integrity-jetski-warranty-pds-v2.2.pdf'),
  ('Machinery', 'Machinery Warranty', 'Machinery',                     'IMACI V1.0', 'integrity-machinery-warranty-pds-v1.0.pdf'),
  ('Truck',     'Truck Warranty',     'Trucks',                        'ITRKI V3.2', 'integrity-truck-warranty-pds-v3.2.pdf'),
]
FORMS = [
  ('Vehicle Condition Report form', 'For privately bought cars, and for warranty transfers. A licensed mechanical workshop completes it.', '/docs/vehicle-condition-report.pdf'),
  ('Warranty Transfer form', 'To move a warranty to the new owner when you sell. Send it to Integrity within 7 days of the sale.', 'https://integritywarranty.com.au/public/assets/images/broucher/Transfer%20Form.pdf'),
  ('Service Records form', 'A record of each service, with dates and odometer readings.', 'https://integritywarranty.com.au/public/assets/images/broucher/Service%20Records.pdf'),
  ('Claim checklist', 'What Integrity needs from you and your repairer when you claim.', 'https://integritywarranty.com.au/pdf/Claim%20checklist%20-%20Integrity.pdf'),
]
SITE = 'https://mydriveshield.com.au'

def shell(path, title, desc, crumb, main, extra_head='', extra_foot=''):
    s = open('contact/index.html', encoding='utf-8').read()
    t, d = html.escape(title, quote=True), html.escape(desc, quote=True)
    s = re.sub(r'<title>.*?</title>', '<title>%s</title>' % t, s, count=1, flags=re.S)
    s = re.sub(r'<meta name="description" content="[^"]*">', '<meta name="description" content="%s">' % d, s, count=1)
    s = re.sub(r'<meta property="og:title" content="[^"]*">', '<meta property="og:title" content="%s">' % t, s, count=1)
    s = re.sub(r'<meta property="og:description" content="[^"]*">', '<meta property="og:description" content="%s">' % d, s, count=1)
    s = s.replace(SITE + '/contact/', SITE + path)
    s = s.replace('"name": "Contact"', '"name": %s' % json.dumps(crumb))
    s = s.replace('</head>', extra_head + '</head>', 1)
    a, b = s.index('<main id="main">'), s.index('</main>') + len('</main>')
    s = s[:a] + '<main id="main">\n' + main + '\n</main>' + s[b:]
    s = s.replace('</body>', extra_foot + '</body>', 1)
    os.makedirs(path.strip('/'), exist_ok=True)
    open(path.strip('/') + '/index.html', 'w', encoding='utf-8').write(s)

def size_mb(f):
    return '%.1f MB' % (os.path.getsize('docs/' + f) / 1048576)

DOC_NAME = 'Product Disclosure Statement and Financial Services Guide'

def build_documents():
    groups = []
    for d in DOCS:
        if d[0] not in groups: groups.append(d[0])
    g_opts = ''.join('<button type="button" class="dl-opt" data-g="%s">%s</button>' % (html.escape(g), html.escape(g)) for g in groups + ['Roadside assistance', 'Forms'])
    cards = ''
    for g, name, label, code, f in DOCS:
        cards += ('<a class="dl-card" data-g="%s" href="/docs/%s" target="_blank" rel="noopener"><span class="dl-kind">%s</span><b>Integrity %s</b>'
                  '<span class="dl-meta">%s · %s · PDF, %s</span><span class="dl-go">Download the PDS</span></a>') % (html.escape(g), f, html.escape(label), html.escape(name), DOC_NAME, code, size_mb(f))
    cards += ('<a class="dl-card" data-g="Roadside assistance" href="/roadside-assistance/"><span class="dl-kind">3 Star and 5 Star</span><b>Roadside assistance terms</b>'
              '<span class="dl-meta">Roadside assistance is a membership, not a warranty, so it has no PDS. The key terms for each plan are on the roadside page.</span><span class="dl-go">Read the roadside terms</span></a>')
    for n, why, u in FORMS:
        cards += ('<a class="dl-card" data-g="Forms" href="%s" target="_blank" rel="noopener"><span class="dl-kind">Integrity form</span><b>%s</b><span class="dl-meta">%s</span><span class="dl-go">Download the form</span></a>') % (u, html.escape(n), html.escape(why))
    rows = ''.join('<tr><th scope="row">Integrity %s</th><td>%s</td><td>%s</td><td><a href="/docs/%s">Download PDS</a> (%s)</td></tr>' % (html.escape(n), html.escape(l), c, f, size_mb(f)) for g, n, l, c, f in DOCS)
    frows = ''.join('<tr><th scope="row">%s</th><td>%s</td><td><a href="%s" target="_blank" rel="noopener">Download</a></td></tr>' % (html.escape(n), html.escape(w), u) for n, w, u in FORMS)
    main = '''<section class="page-hero">
  <div class="wrap">
    <nav class="crumbs" aria-label="Breadcrumb"><a href="/">Home</a> / <span aria-current="page">Product documents</span></nav>
    <h1>Product documents (PDS)</h1>
    <p>Download the Product Disclosure Statement for any warranty we arrange. Every document here is the current version from Integrity Car Care.</p>
  </div>
</section>
<div class="doc">
<h2>Find your document</h2>
<div class="dl" id="dl">
  <p class="dl-q"><span class="dl-n">1</span> What is it for?</p>
  <div class="dl-opts" id="dl-g">''' + g_opts + '''</div>
  <p class="dl-q" id="dl-q2" hidden><span class="dl-n">2</span> <span id="dl-q2t">Choose the cover</span></p>
  <div class="dl-cards" id="dl-cards">''' + cards + '''</div>
</div>
<div class="note"><p><b>What is a PDS?</b> A Product Disclosure Statement sets out what a warranty covers, what it does not cover, the claim limits, the servicing you must keep up, how to claim and how to cancel. Each one here also contains the Financial Services Guide. Please read it before you buy.</p></div>
<h2>All warranty documents</h2>
<div class="tbl-scroll"><table class="cmp">
<thead><tr><th scope="col">Warranty</th><th scope="col">In short</th><th scope="col">Version</th><th scope="col">Document</th></tr></thead>
<tbody>''' + rows + '''</tbody></table></div>
<p>Not sure which warranty your car can have? <a href="/?start=warranty#quote">Enter your car</a> and we show only the ones it qualifies for. Already a customer? The PDS that applies to you is the version named on your warranty schedule. Call <a href="tel:0485007300">0485 007 300</a> if you need an earlier version.</p>
<h2>Forms</h2>
<div class="tbl-scroll"><table class="cmp">
<tbody>''' + frows + '''</tbody></table></div>
<h2>Roadside assistance</h2>
<p>Roadside assistance is a membership, not a warranty, so it has no PDS. The key terms for the 3 Star and 5 Star plans are on the <a href="/roadside-assistance/">roadside assistance page</a> and are shown again before you pay.</p>
<h2>Our own policies</h2>
<p><a href="/privacy">Privacy Policy</a> · <a href="/terms/">Terms of Use</a> · <a href="/complaints/">Complaints</a></p>
</div>'''
    head = '''<style>
.dl{border:1px solid var(--line,#E5E7EB);border-radius:16px;padding:22px;background:#fff;margin:8px 0 22px}
.dl-q{font-weight:700;color:var(--navy,#0B2545);margin:0 0 12px;display:flex;align-items:center;gap:10px}
.dl-n{display:inline-flex;width:26px;height:26px;border-radius:50%;background:var(--navy,#0B2545);color:#fff;align-items:center;justify-content:center;font-size:13px;flex:none}
.dl-opts{display:flex;flex-wrap:wrap;gap:10px;margin-bottom:20px}
.dl-opt{font:inherit;font-weight:600;padding:12px 18px;border-radius:999px;border:2px solid #CBD5E1;background:#fff;color:var(--navy,#0B2545);cursor:pointer}
.dl-opt:hover{border-color:var(--orange,#F97316)}
.dl-opt[aria-pressed="true"]{background:var(--navy,#0B2545);border-color:var(--navy,#0B2545);color:#fff}
.dl-cards{display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:14px}
.dl-card{display:flex;flex-direction:column;gap:6px;padding:16px;border:1px solid #CBD5E1;border-radius:12px;text-decoration:none;color:inherit;background:#F8FAFC}
.dl-card:hover{border-color:var(--orange,#F97316);background:#fff}
.dl-card b{color:var(--navy,#0B2545);font-size:17px}
.dl-kind{font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:.04em;color:#B45309}
.dl-meta{font-size:13px;color:#64748B;line-height:1.45}
.dl-go{margin-top:auto;padding-top:8px;font-weight:700;color:#C2410C}
.dl.js .dl-card{display:none}.dl.js .dl-card.on{display:flex}
.tbl-scroll{overflow-x:auto}
</style>
'''
    foot = '''<script>
(function(){var dl=document.getElementById('dl');if(!dl)return;dl.classList.add('js');
var opts=[].slice.call(dl.querySelectorAll('.dl-opt')),cards=[].slice.call(dl.querySelectorAll('.dl-card')),q2=document.getElementById('dl-q2'),q2t=document.getElementById('dl-q2t');
function pick(g){opts.forEach(function(o){o.setAttribute('aria-pressed',o.dataset.g===g?'true':'false')});
cards.forEach(function(c){c.classList.toggle('on',c.dataset.g===g)});q2.hidden=false;
q2t.textContent=g==='Forms'?'Choose the form':g==='Roadside assistance'?'Roadside terms':'Choose the cover';}
opts.forEach(function(o){o.setAttribute('aria-pressed','false');o.addEventListener('click',function(){pick(o.dataset.g)})});
pick(opts[0].dataset.g);})();
</script>
'''
    shell('/documents/', 'Product Documents: Warranty PDS Downloads | MyDriveShield',
          'Download the Product Disclosure Statement (PDS) and Financial Services Guide for every Integrity warranty MyDriveShield arranges, plus transfer and claim forms.',
          'Product documents', main, head, foot)

def build_search():
    main = '''<section class="page-hero">
  <div class="wrap">
    <nav class="crumbs" aria-label="Breadcrumb"><a href="/">Home</a> / <span aria-current="page">Search</span></nav>
    <h1>Search MyDriveShield</h1>
    <form class="sr-form" role="search" action="/search/" method="get" onsubmit="return false">
      <label for="sr-q" class="sr-only">Search this site</label>
      <input type="search" id="sr-q" name="q" placeholder="Try: transfer, turbo, PDS, cancel, towing" autocomplete="off" autofocus>
    </form>
  </div>
</section>
<div class="doc">
<p id="sr-status" role="status" aria-live="polite">Type a word above. Results appear as you type.</p>
<ol id="sr-list" class="sr-list"></ol>
<noscript><p>Search needs JavaScript. You can also browse the <a href="/faq/">FAQ</a> or the <a href="/documents/">product documents</a>.</p></noscript>
</div>'''
    head = '''<meta name="robots" content="noindex, follow">
<style>
.sr-form{margin-top:16px;max-width:640px}
.sr-form input{width:100%;font:inherit;font-size:18px;padding:15px 18px;border-radius:12px;border:2px solid transparent;background:#fff;color:#0B2545}
.sr-form input:focus{outline:none;border-color:var(--orange,#F97316)}
.sr-only{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}
.sr-list{list-style:none;padding:0;margin:0}
.sr-list li{padding:16px 0;border-bottom:1px solid #E5E7EB}
.sr-list a{font-weight:700;font-size:18px;color:var(--navy,#0B2545);text-decoration:none}
.sr-list a:hover{text-decoration:underline}
.sr-list .sr-page{display:block;font-size:13px;color:#64748B;margin-top:2px}
.sr-list p{margin:6px 0 0;color:#374151;font-size:15px;line-height:1.5}
.sr-list mark{background:#FED7AA;color:inherit;padding:0 2px;border-radius:3px}
</style>
'''
    foot = '<script src="/assets/search.js?v=1" defer></script>\n'
    shell('/search/', 'Search | MyDriveShield', 'Search the MyDriveShield website for warranty, roadside, claims and product document information.', 'Search', main, head, foot)

SKIP = {'404.html', 'confirmation.html', 'upload.html', 'staff/index.html', 'search/index.html'}
def text_of(h):
    h = re.sub(r'<(script|style|noscript|svg)\b.*?</\1>', ' ', h, flags=re.S | re.I)
    h = re.sub(r'<[^>]+>', ' ', h)
    return re.sub(r'\s+', ' ', html.unescape(h)).strip()

def build_index():
    out = []
    for f in sorted(glob.glob('**/*.html', recursive=True)):
        if f in SKIP: continue
        s = open(f, encoding='utf-8').read()
        if re.search(r'<meta name="robots" content="[^"]*noindex', s): continue
        if '<title>' not in s: continue  # e.g. the Google site verification file
        url = '/' + f.replace('index.html', '') if f.endswith('index.html') else '/' + (f[:-5] if f in ('partners.html', 'privacy.html') else f)
        title = text_of(re.search(r'<title>(.*?)</title>', s, re.S).group(1)).split(' | ')[0]
        m = re.search(r'<main\b.*?</main>', s, re.S)
        body = m.group(0) if m else s
        body = re.sub(r'<(nav|form|select|datalist|button)\b.*?</\1>', lambda x: ' ' if x.group(1) != 'button' else x.group(0), body, flags=re.S | re.I)
        parts = re.split(r'(<h[23]\b[^>]*>.*?</h[23]>)', body, flags=re.S | re.I)
        head, anchor = title, ''
        chunks = [(head, anchor, parts[0])]
        for i in range(1, len(parts), 2):
            hm = parts[i]
            idm = re.search(r'\bid="([^"]+)"', hm)
            chunks.append((text_of(hm), idm.group(1) if idm else '', parts[i + 1] if i + 1 < len(parts) else ''))
        for hd, an, tx in chunks:
            t = text_of(tx)
            if len(t) < 40 and hd != title: continue
            out.append({'u': url + ('#' + an if an else ''), 'p': title, 'h': hd, 't': t[:1600]})
    for g, n, l, c, f in DOCS:
        out.append({'u': '/docs/' + f, 'p': 'Product documents', 'h': 'Integrity %s PDS (%s)' % (n, c),
                    't': 'Download the %s for the Integrity %s. %s. PDS, FSG, terms and conditions, T&Cs, policy document, exclusions, claim limits, cancellation.' % (DOC_NAME, n, l)})
    json.dump(out, open('assets/search-index.json', 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    return len(out)

if __name__ == '__main__':
    build_documents(); build_search(); print('search entries:', build_index())
