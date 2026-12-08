#!/usr/bin/env python3
"""Build /roadside-assistance-<state>/ pages from the roadside cost page shell.
Run from the repo root. Club prices are the club's own published prices taken 30/11/2026
(same data as /roadside-assistance-cost/)."""
import re, json, html, subprocess, sys

BASE = "https://mydriveshield.com.au"
OURS = [("MyDriveShield 3 Star", "$88", "20 km", "50 km", "4 call-outs a year"),
        ("MyDriveShield 5 Star", "$154", "50 km", "100 km", "Unlimited call-outs, lockout, car hire and accommodation more than 100 km from home")]

STATES = {
 "nsw": dict(name="New South Wales", short="NSW", club="NRMA",
   rows=[("NRMA Basic Care","$124","Not on price page","Not on price page",""),
         ("NRMA Everyday Care","$139","Not on price page","Not on price page",""),
         ("NRMA Complete Care","$249","Not on price page","Not on price page",""),
         ("NRMA Ultimate Care","$309","Not on price page","Not on price page","")],
   source=("https://www.mynrma.com.au/roadside-assistance/price-change-2026","NRMA 2026 price change","Standard tier prices from 17/09/2026. NRMA's price page does not list towing distances or call-out limits."),
   towns="Sydney, Newcastle, Wollongong, the Central Coast or any regional town such as Dubbo, Tamworth or Wagga Wagga",
   country="On long country runs such as the Newell or New England highways, the country limit is the one that matters: 50 km on 3 Star and 100 km on 5 Star.",
   start="Two working days after payment, with a $160 emergency join-up fee if you need help before then.",
   used="/used-car-warranty-nsw/", used_label="Used car warranty rules in NSW"),
 "vic": dict(name="Victoria", short="VIC", club="RACV",
   rows=[("RACV Roadside Care","$144","20 km","To nearest RACV service centre","Unlimited call-outs, fair use"),
         ("RACV Extra Care","$240","60 km","60 km","Unlimited call-outs, fair use"),
         ("RACV Total Care","$337","100 km","100 km","")],
   source=("https://www.racv.com.au/cars-transport/roadside-assistance.html","RACV roadside assistance plans","Prices valid from 01/08/2026. RACV says help is available 24 hours after purchase."),
   towns="Melbourne, Geelong, Ballarat, Bendigo or any regional town such as Shepparton, Mildura or Warrnambool",
   country="In country Victoria, for example the Hume or Western highways or the Great Ocean Road, the country limit applies: 50 km on 3 Star and 100 km on 5 Star.",
   start="Two working days after payment, with a $160 emergency join-up fee if you need help before then.",
   used="/used-car-warranty-vic/", used_label="Used car warranty rules in Victoria"),
 "qld": dict(name="Queensland", short="QLD", club="RACQ",
   rows=[("RACQ Everyday Lite","$80","None (attendance only)","None","No tow included"),
         ("RACQ Everyday","$109","20 km","20 km",""),
         ("RACQ Ultra Care","$227","60 km","60 km","Attendance up to 120 km"),
         ("RACQ Ultimate Care","$310","100 km","100 km","")],
   source=("https://www.racq.com.au/car/roadside-assistance/compare-roadside","RACQ compare roadside options","Prices valid from 01/01/2026. RACQ lists attendance and towing distances, not call-out limits."),
   towns="Brisbane, the Gold Coast, the Sunshine Coast, Townsville, Cairns, Toowoomba or any regional town such as Mackay or Rockhampton",
   country="Queensland has long stretches between towns, for example the Bruce and Warrego highways, so the country limit matters most: 50 km on 3 Star and 100 km on 5 Star. If you drive those roads often, compare that limit first.",
   start="Two working days after payment, with a $160 emergency join-up fee if you need help before then.",
   used="/statutory-warranty-used-car/", used_label="Statutory warranty on used cars by state"),
 "sa": dict(name="South Australia", short="SA", club="RAA",
   rows=[("RAA Standard","$135","10 km","10 km ($94 limit)","4 call-outs a year"),
         ("RAA Plus","$214","20 km","20 km ($188 limit)","Unlimited call-outs"),
         ("RAA Premium","$293","50 km","50 km ($470 limit)","")],
   source=("https://www.raa.com.au/motor/road-service","RAA road service","No price date given. RAA lists a $154 service fee for new members who call within 48 hours of buying."),
   towns="Adelaide or any regional town such as Mount Gambier, Whyalla, Port Augusta or Murray Bridge",
   country="Outside Adelaide, for example on the Eyre or Sturt highways, the country limit applies: 50 km on 3 Star and 100 km on 5 Star.",
   start="Two working days after payment, with a $160 emergency join-up fee if you need help before then.",
   used="/statutory-warranty-used-car/", used_label="Statutory warranty on used cars by state"),
 "wa": dict(name="Western Australia", short="WA", club="RAC WA",
   rows=[("RAC WA Standard","$128","25 km","80 km","Unlimited call-outs"),
         ("RAC WA Classic","$220","100 km","200 km","Up to 2 tows per incident"),
         ("RAC WA Ultimate","$330","100 km","200 km",""),
         ("RAC WA Ultimate plus","$410","200 km","300 km","")],
   source=("https://rac.com.au/car-motoring/roadside-assistance/compare","RAC WA compare roadside assistance","No price date given. RAC WA charges an extra fee for help within 48 hours of joining."),
   towns="Perth, Mandurah, Bunbury or any regional town such as Geraldton, Kalgoorlie, Albany or Broome",
   country="Distances in Western Australia are long. Outside a town the country limit applies: 50 km on 3 Star and 100 km on 5 Star. RAC WA's plans tow further in the country (80 km to 300 km), so if you drive remote roads often, compare towing distance before price.",
   start="Two working days after payment, with a $160 emergency join-up fee if you need help before then.",
   used="/used-car-warranty-wa/", used_label="Used car warranty rules in WA"),
 "tas": dict(name="Tasmania", short="TAS", club="RACT", taken="07/12/2026",
   rows=[("RACT Roadside Advantage","$144","15 km","32 km","6 call-outs a year"),
         ("RACT Roadside Ultimate","$264","Unlimited (conditions apply)","Unlimited (conditions apply)","Up to $5,000 in benefits a year")],
   source=("https://www.ract.com.au/cars-and-driving/roadside-assistance","RACT roadside assistance","No price date given. RACT also offers family, group and business plans."),
   towns="Hobart, Launceston, Devonport, Burnie or any regional town such as Ulverstone, Kingston or Queenstown",
   country="On country roads such as the Midland, Lyell or Murchison highways, the country limit applies: 50 km on 3 Star and 100 km on 5 Star. RACT Roadside Ultimate advertises unlimited towing (conditions apply), so if you drive the west coast or the highlands often, compare towing before price.",
   start="Two working days after payment, with a $160 emergency join-up fee if you need help before then.",
   used="/statutory-warranty-used-car/", used_label="Statutory warranty on used cars by state"),
 "nt": dict(name="the Northern Territory", descname="the NT", short="NT", club="AANT", taken="07/12/2026",
   rows=[("AANT Standard","$133","8 km","32 km","8 call-outs a year"),
         ("AANT Plus","$207","20 km","100 km",""),
         ("AANT Premium","$272","50 km","200 km","Unlimited call-outs")],
   source=("https://www.aant.com.au/Join","AANT membership","No price date given. AANT's Plus plan adds a second tow to a nominated repairer of up to 20 km."),
   towns="Darwin, Palmerston, Alice Springs, Katherine or Tennant Creek",
   country="Distances in the Territory are long. Outside a town the country limit applies: 50 km on 3 Star and 100 km on 5 Star. AANT Premium tows up to 200 km in regional areas, so if you drive the Stuart Highway or other remote roads often, compare towing distance before price.",
   start="Two working days after payment, with a $160 emergency join-up fee if you need help before then.",
   used="/statutory-warranty-used-car/", used_label="Statutory warranty on used cars by state"),
 "act": dict(name="the ACT", short="ACT", club="NRMA", taken="07/12/2026",
   rows=[("NRMA Basic Care","$124","Not on price page","Not on price page",""),
         ("NRMA Everyday Care","$139","Not on price page","Not on price page",""),
         ("NRMA Complete Care","$249","Not on price page","Not on price page",""),
         ("NRMA Ultimate Care","$309","Not on price page","Not on price page","")],
   source=("https://www.mynrma.com.au/roadside-assistance/price-change-2026","NRMA 2026 price change","Standard tier prices from 17/09/2026. NRMA's price page does not list separate ACT prices, towing distances or call-out limits."),
   towns="Canberra, including Belconnen, Tuggeranong, Gungahlin and Woden",
   country="Trips out of Canberra on the Barton, Federal or Monaro highways take you into country New South Wales, where the country limit applies outside a town: 50 km on 3 Star and 100 km on 5 Star.",
   start="Two working days after payment, with a $160 emergency join-up fee if you need help before then.",
   used="/statutory-warranty-used-car/", used_label="Statutory warranty on used cars by state"),
}

def table(rows, headers):
    th = "".join(f'<th scope="col">{h}</th>' for h in headers)
    trs = ""
    for r in rows:
        bold = r[0].startswith("MyDriveShield")
        cells = [f"<b>{c}</b>" if bold and i < 2 else c for i, c in enumerate(r)]
        trs += "<tr>" + "".join(f"<td>{c}</td>" for c in cells) + "</tr>"
    return f'<div class="ptable-wrap"><table class="ptable"><thead><tr>{th}</tr></thead><tbody>{trs}</tbody></table></div>'

def build(shell, key, s, published, modified):
    url = f"{BASE}/roadside-assistance-{key}/"
    S, N, C = s["short"], s["name"], s["club"]
    title = f"Roadside Assistance {S}: 24/7 from $88 | MyDriveShield"
    h1 = f"Roadside assistance {S}: 24/7 cover from $88 a year"
    desc = f"24/7 roadside assistance anywhere in {s.get('descname', N)} and Australia-wide. 3 Star $88 a year, 5 Star $154. No club membership needed. {C} prices compared."
    assert len(desc) <= 158, (key, len(desc))
    faqs = [
      (f"Does MyDriveShield roadside assistance cover all of {N}?",
       f"Yes. Cover applies anywhere in {N} and across the rest of Australia, 24 hours a day, 7 days a week. Towing limits depend on whether you break down in a town (metro limit) or outside one (country limit)."),
      (f"How much is roadside assistance in {S}?",
       f"MyDriveShield 3 Star is $88 a year and 5 Star is $154 a year, the same price in every state. {C}'s own published prices for a new member start at {s['rows'][0][1]} a year (taken {s.get('taken','30/11/2026')})."),
      (f"Do I need to be an {C} member to get roadside assistance in {S}?",
       "No. MyDriveShield roadside is a standalone plan with no club membership and no warranty needed. It is provided by Extended Dealer Services Pty Ltd (EDS)."),
      (f"Does my plan work if I drive interstate from {S}?",
       "Yes. The same plan covers you in every state and territory, so a trip interstate needs no extra cover."),
      ("When does cover start?", s["start"]),
    ]
    faq_html = "".join(f'<div class="qa"><button aria-expanded="false">{html.escape(q)}<span class="plus">+</span></button><div class="ans"><p>{html.escape(a)}</p></div></div>' for q, a in faqs)
    comp_rows = OURS + s["rows"]
    others = ", ".join(f'<a href="/roadside-assistance-{k}/">{v["short"]}</a>' for k, v in STATES.items() if k != key)
    src_url, src_label, src_note = s["source"]
    main = f'''<main id="main">
<section class="page-hero">
  <div class="wrap">
    <nav class="crumbs" aria-label="Breadcrumb"><a href="/">Home</a> / <a href="/roadside-assistance/">Roadside assistance</a> / <span aria-current="page">{S}</span></nav>
    <h1>{h1}</h1>
    <p>Roadside help anywhere in {N}, and the rest of Australia, 24 hours a day, 7 days a week. 3 Star is $88 a year and 5 Star is $154 a year. No club membership or warranty needed.</p>
    <div class="hx-actions"><a href="/?start=roadside#quote" class="btn btn-primary btn-lg">Buy roadside from $88</a></div>
  </div>
</section>
<div class="doc">
<p><b>Short answer:</b> MyDriveShield roadside assistance costs the same in {S} as everywhere else: <b>$88 a year</b> for 3 Star and <b>$154 a year</b> for 5 Star, or less a year on multi-year plans. Breakdowns anywhere in {N} are covered. The call-out line, 1800 422 772, is open 24/7.</p>
<div class="toc"><b>On this page</b><ul><li><a href="#plans">Plans and prices</a></li><li><a href="#club">Compared with {C}</a></li><li><a href="#towing">Towing in {S}</a></li><li><a href="#interstate">Driving interstate</a></li><li><a href="#call">How to call</a></li><li><a href="#faq">Common questions</a></li></ul></div>
<details class="more" open><summary><h2 id="plans">Roadside assistance plans and prices in {S}</h2></summary>
{table([("3 Star","$88","$176","$264","$352","$440"),("5 Star","$154","$300","$398","$510","$610")],["Plan","1 year","2 years","3 years","4 years","5 years"])}
<p>Prices include GST. 3 Star includes 4 call-outs a year, towing up to 20 km in a town or 50 km in the country, jumpstarts, a flat tyre change with your roadworthy spare and up to 10 litres of emergency fuel (fuel at your cost). 5 Star adds unlimited call-outs, towing up to 50 km in a town or 100 km in the country, lockout help, and car hire and accommodation if you break down more than 100 km from home. <a href="/roadside-assistance/">Full plan details</a>.</p>
</details>
<details class="more"><summary><h2 id="club">{S} roadside assistance prices: MyDriveShield and {C}</h2></summary>
<p>{C}'s plans as published on {C}'s own website, for one vehicle, new member, paid yearly, next to ours.</p>
{table(comp_rows,["Plan","Price a year","Town towing","Country towing","Notes"])}
<p>Source: <a href="{src_url}" rel="nofollow noopener" target="_blank">{src_label}</a>, taken {s.get('taken','30/11/2026')}. {src_note} Club roadside comes with club membership and member benefits; ours is a standalone plan. Club prices change, usually once a year, so check the club's site before you buy. MyDriveShield is not affiliated with {C}. All clubs: <a href="/roadside-assistance-cost/">roadside assistance cost compared</a>.</p>
</details>
<details class="more"><summary><h2 id="towing">Towing in {S}: town and country limits</h2></summary>
<p>If you break down in {s['towns']}, the town (metro) towing limit applies: 20 km on 3 Star and 50 km on 5 Star, to the nearest repairer or place of safety.</p>
<p>{s['country']}</p>
<p>Towing further, or to a repairer of your choice, can be arranged. The tow operator quotes it and you pay them at the time.</p>
</details>
<details class="more"><summary><h2 id="interstate">Driving interstate from {S}</h2></summary>
<p>Cover is Australia-wide, so the same plan works in every state and territory. You don't need extra cover for a holiday drive or a move interstate. Towing covers vehicles up to 3.5 tonnes and 5.5 metres.</p>
</details>
<details class="more"><summary><h2 id="call">24/7 roadside assistance in {S}: how to call</h2></summary>
<p>Call <a href="tel:1800422772">1800 422 772</a>, open 24 hours a day, 7 days a week. Have your registration number ready. Our sales line, 0485 007 300, is for buying and order questions, not breakdowns.</p>
</details>
<details class="more"><summary><h2 id="faq">Roadside assistance {S}: common questions</h2></summary>
<div class="faq" style="margin:0">{faq_html}</div>
</details>
<p>This is a summary. Benefits, limits and conditions are set out in the EDS roadside membership terms, sent with your membership confirmation. Membership fees are non-refundable.</p>
<div class="cta-row"><a href="/?start=roadside#quote" class="btn btn-primary btn-lg">Buy roadside assistance</a></div>
<p>Related: <a href="/roadside-assistance/">roadside assistance plans in full</a>, <a href="/roadside-assistance-cost/">roadside assistance cost compared</a>, <a href="{s['used']}">{s['used_label']}</a>.</p>
<p>Other states and territories: {others}.</p>
</div>
</main>'''
    t = shell
    t = re.sub(r"<main.*?</main>", lambda m: main, t, count=1, flags=re.S)
    t = re.sub(r"<title>[^<]*</title>", f"<title>{title}</title>", t, count=1)
    t = re.sub(r'(<meta name="description" content=")[^"]*', lambda m: m.group(1) + desc, t, count=1)
    t = re.sub(r'(<meta property="og:description" content=")[^"]*', lambda m: m.group(1) + desc, t, count=1)
    t = re.sub(r'(<meta property="og:title" content=")[^"]*', lambda m: m.group(1) + title, t, count=1)
    t = re.sub(r'(<link rel="canonical" href=")[^"]*', lambda m: m.group(1) + url, t, count=1)
    t = re.sub(r'(<meta property="og:url" content=")[^"]*', lambda m: m.group(1) + url, t, count=1)
    # replace all JSON-LD blocks with fresh ones
    t = re.sub(r'<script type="application/ld\+json">.*?</script>\n?', "", t, flags=re.S)
    org = {"@type": "Organization", "@id": BASE + "/#organization", "name": "MyDriveShield", "url": BASE + "/", "logo": {"@type": "ImageObject", "url": BASE + "/apple-touch-icon.png"}}
    ld = [
      {"@context": "https://schema.org", "@type": "BreadcrumbList", "itemListElement": [
        {"@type": "ListItem", "position": 1, "name": "Home", "item": BASE + "/"},
        {"@type": "ListItem", "position": 2, "name": "Roadside assistance", "item": BASE + "/roadside-assistance/"},
        {"@type": "ListItem", "position": 3, "name": f"Roadside assistance {S}", "item": url}]},
      {"@context": "https://schema.org", "@type": "FAQPage", "mainEntity": [
        {"@type": "Question", "name": q, "acceptedAnswer": {"@type": "Answer", "text": a}} for q, a in faqs]},
      {"@context": "https://schema.org", "@type": "Service", "name": f"Roadside assistance {S}", "serviceType": "Roadside assistance",
       "areaServed": [{"@type": "State", "name": N}, {"@type": "Country", "name": "Australia"}], "provider": org,
       "offers": [{"@type": "Offer", "name": "3 Star, 1 year", "price": "88", "priceCurrency": "AUD"},
                  {"@type": "Offer", "name": "5 Star, 1 year", "price": "154", "priceCurrency": "AUD"}]},
    ]
    art = {"@context": "https://schema.org", "@type": "Article", "headline": h1, "description": desc, "url": url, "mainEntityOfPage": url,
           "datePublished": published, "dateModified": modified, "inLanguage": "en-AU", "author": org, "publisher": org,
           "image": BASE + "/img/hero/roadside-1920.jpg"}
    blocks = '<script type="application/ld+json">' + json.dumps(ld, ensure_ascii=False) + '</script>\n<script type="application/ld+json">' + json.dumps(art, ensure_ascii=False) + "</script>\n"
    t = t.replace("</head>", blocks + "</head>", 1)
    return t

if __name__ == "__main__":
    import os
    today = sys.argv[1]
    shell = open("roadside-assistance-cost/index.html").read()
    for key, s in STATES.items():
        os.makedirs(f"roadside-assistance-{key}", exist_ok=True)
        path = f"roadside-assistance-{key}/index.html"
        published = today
        if os.path.exists(path):  # keep the first publish date when a page is rebuilt
            m = re.search(r'"datePublished": "([0-9-]+)"', open(path).read())
            if m: published = m.group(1)
        open(path, "w").write(build(shell, key, s, published, today))
        print("built", key)
