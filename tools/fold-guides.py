"""Fold each H2 section of the long guide pages into a closed <details class="more"> block.
Text stays in the page (search engines read it); phones show a short list of headings instead of a long scroll.
Idempotent: a page that already has folded sections is skipped. Run from the repo root: python3 tools/fold-guides.py
"""
import re, sys
PAGES = ['extended-car-warranty', 'integrity-car-care-warranty', 'best-extended-car-warranty-australia', 'statutory-warranty-used-car',
         'toyota-extended-warranty', 'bmw-extended-warranty', 'mercedes-extended-warranty', 'audi-extended-warranty',
         'volkswagen-extended-warranty', 'land-rover-extended-warranty', 'used-car-warranty-nsw', 'used-car-warranty-vic', 'used-car-warranty-wa', 'roadside-assistance-cost', 'presidian-vs-integrity-warranty']
OPEN_ON_HASH = ('<script>(function(){function o(){var id=location.hash.slice(1);if(!id)return;var e=document.getElementById(id);if(!e)return;'
                'var d=e.closest("details");if(d&&!d.open)d.open=true;e.scrollIntoView();}window.addEventListener("hashchange",o);o();})();</script>\n')
TAG = re.compile(r'<(/?)(div|section|details|table|ul|ol|article)\b[^>]*>', re.I)

def doc_bounds(s):
    a = s.index('<div class="doc">'); i = a + len('<div class="doc">'); depth = 1
    for m in re.finditer(r'<(/?)div\b[^>]*>', s[i:]):
        depth += -1 if m.group(1) else 1
        if depth == 0: return i, i + m.start()
    raise ValueError('doc not closed')

def top_level_h2(inner):
    out, depth, pos = [], 0, 0
    events = [(m.start(), 'tag', m) for m in TAG.finditer(inner)] + [(m.start(), 'h2', m) for m in re.finditer(r'<h2[ >]', inner)]
    for p, kind, m in sorted(events, key=lambda e: e[0]):
        if kind == 'tag': depth += -1 if m.group(1) else 1
        elif depth == 0: out.append(p)
    return out

for name in PAGES:
    f = name + '/index.html'; s = open(f, encoding='utf-8').read()
    if '<details class="more">' in s: print('skip (already folded)', f); continue
    a, b = doc_bounds(s); inner = s[a:b]; cuts = top_level_h2(inner)
    if len(cuts) < 4: print('skip (few sections)', f); continue
    parts = [inner[:cuts[0]]]
    for i, c in enumerate(cuts):
        seg = inner[c:cuts[i+1]] if i + 1 < len(cuts) else inner[c:]
        m = re.match(r'<h2[^>]*>.*?</h2>', seg, re.S); assert m, (f, seg[:60])
        body = seg[m.end():].strip('\n')
        parts.append('<details class="more"><summary>%s</summary>\n%s\n</details>\n' % (m.group(0), body))
    new = ''.join(parts)
    strip = lambda t: re.sub(r'\s+', ' ', re.sub(r'<[^>]+>', ' ', t)).strip()
    assert strip(new) == strip(inner), f          # not one word lost or moved
    s = s[:a] + new + s[b:]
    if 'window.addEventListener("hashchange",o)' not in s:
        k = s.rindex('<script src="/assets/chat.js'); s = s[:k] + OPEN_ON_HASH + s[k:]
    open(f, 'w', encoding='utf-8').write(s); print('folded %2d sections  %s' % (len(cuts), f))
