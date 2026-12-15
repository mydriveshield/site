#!/usr/bin/env python3
"""Builds the guides hub and the article pages from data in this file.
Shell: dealer-warranty-expiring/index.html (header, footer, styles, scripts).
Run from the repo root:  python3 tools/build-guides.py 2026-12-15
Each page keeps its first publish date on a rebuild. Then run tools/build-pages.py for the search index."""
import re, sys, json, html, os

BASE = "https://mydriveshield.com.au"
CHECKED = "09/12/2026"
ORG = {"@type": "Organization", "@id": BASE + "/#organization", "name": "MyDriveShield", "url": BASE + "/",
       "logo": {"@type": "ImageObject", "url": BASE + "/logo-512.png"}}
DISCLAIMER = ('<p style="font-size:13.5px;color:var(--muted)">MyDriveShield gives factual information and arranges cover as '
              "Integrity Car Care's Authorised Representative. We don't give general or personal advice. Read the PDS before you buy.</p>")
e = html.escape

def faq_html(faqs):
    return '<div class="faq" style="margin:0">' + "".join(
        f'<div class="qa"><button aria-expanded="false">{e(q)}<span class="plus">+</span></button><div class="ans"><p>{e(a)}</p></div></div>'
        for q, a in faqs) + "</div>"

def section(id_, h2, body, open_=False):
    return f'<details class="more"{" open" if open_ else ""}><summary><h2 id="{id_}">{h2}</h2></summary>\n{body}\n</details>\n'

def toc(items):
    return '<div class="toc"><b>On this page</b><ul>' + "".join(f'<li><a href="#{i}">{t}</a></li>' for i, t in items) + "</ul></div>\n"

# ---------------------------------------------------------------- new car warranty by brand
# brand, standard term, longer term and its condition, our page, source label, source url
SRC_CX = ("CarExpert, 25/01/2026", "https://www.carexpert.com.au/car-news/australias-best-new-car-warranties-in-2026")
BRANDS = [
 ("Audi", "5 years, unlimited km", "", "/audi-extended-warranty/", "Audi Australia", "https://www.audi.com.au/en/owners/warranty/"),
 ("BMW", "5 years, unlimited km", "", "/bmw-extended-warranty/", *SRC_CX),
 ("BYD", "6 years or 150,000 km", "", "/hybrid-electric-car-warranty/", "BYD Australia", "https://www.byd.com/au/support/service.html"),
 ("Chery", "7 years, unlimited km", "", "/extended-car-warranty/", *SRC_CX),
 ("Ford", "5 years, unlimited km", "7 years, unlimited km on new Fords from 1/9/2026, if serviced in Ford's dealer network", "/ford-extended-warranty/", "CarExpert, 09/09/2026", "https://www.carexpert.com.au/car-news/ford-australia-extends-new-car-warranty-to-seven-years"),
 ("GWM and Haval", "7 years, unlimited km", "", "/gwm-haval-extended-warranty/", "GWM Australia", "https://www.gwmanz.com/au/ownership/warranty"),
 ("Honda", "5 years, unlimited km", "Up to 3 more years with Honda Extend, if serviced at a Honda Service Centre", "/honda-extended-warranty/", "Honda Australia; Honda Extend: CarExpert, 25/01/2026", "https://www.honda.com.au/owners/warranty/5-year-warranty-terms-and-conditions"),
 ("Hyundai", "5 years, unlimited km", "Up to 7 years on passenger cars first registered from 1/6/2025, if every scheduled service is done at a Hyundai dealer", "/hyundai-extended-warranty/", "Hyundai Australia", "https://www.hyundai.com/au/en/owning/myhyundaicare/warranty"),
 ("Isuzu UTE", "6 years or 150,000 km", "", "/isuzu-extended-warranty/", "Isuzu UTE Australia", "https://www.isuzuute.com.au/owners/warranty"),
 ("Jeep", "5 years or 100,000 km", "", "/jeep-extended-warranty/", *SRC_CX),
 ("Kia", "7 years, unlimited km", "", "/kia-extended-warranty/", "Kia Australia", "https://www.kia.com/au/owners/warranty.html"),
 ("Land Rover", "5 years, unlimited km", "", "/land-rover-extended-warranty/", "Land Rover Australia", "https://www.landrover.com.au/ownership/warranty/index.html"),
 ("Lexus", "5 years, unlimited km", "", "/lexus-extended-warranty/", "Lexus Australia", "https://www.lexus.com.au/smallprint/warranty"),
 ("Mazda", "5 years, unlimited km", "", "/mazda-extended-warranty/", "Mazda Australia", "https://www.mazda.com.au/owners/warranty/new-vehicle-warranty-terms-and-conditions/"),
 ("Mercedes-Benz", "5 years, unlimited km", "", "/mercedes-extended-warranty/", "Mercedes-Benz Australia", "https://www.mercedes-benz.com.au/passengercars/services/warranty.html"),
 ("MG", "7 years, unlimited km", "Up to 10 years or 250,000 km on eligible private cars, if every service is done at an MG dealer", "/mg-extended-warranty/", "MG Motor Australia", "https://mgmotor.com.au/pages/warranty"),
 ("Mitsubishi", "5 years or 100,000 km", "Up to 10 years or 200,000 km, if every scheduled service is done at a Mitsubishi dealer", "/mitsubishi-extended-warranty/", "Mitsubishi Motors Australia", "https://www.mitsubishi-motors.com.au/owners/diamond-advantage/warranty.html"),
 ("Nissan", "5 years, unlimited km", "Each Nissan dealer service after year 5 adds a year, up to 10 years or 300,000 km", "/nissan-extended-warranty/", "Nissan Australia", "https://nissan.com.au/owners/warranty.html"),
 ("Porsche", "3 years, unlimited km", "", "/porsche-extended-warranty/", "Porsche Australia", "https://www.porsche.com/australia/accessoriesandservice/porscheservice/vehicleinformation/porsche-warranty-for-new-vehicles/"),
 ("Skoda", "7 years, unlimited km", "", "/skoda-extended-warranty/", "Skoda Australia", "https://www.skoda.com.au/own/warranty"),
 ("Subaru", "5 years, unlimited km", "7 years, unlimited km on Crosstrek, Forester and Outback delivered by 31/12/2026 (offer)", "/subaru-extended-warranty/", "Subaru Australia; offer: CarExpert, 03/12/2026", "https://www.subaru.com.au/new-vehicle-warranty"),
 ("Suzuki", "5 years, unlimited km", "", "/suzuki-extended-warranty/", "Suzuki Australia", "https://www.suzuki.com.au/warranty-terms-postsep2019/"),
 ("Tesla", "5 years, unlimited km", "", "/hybrid-electric-car-warranty/", "Tesla Australia", "https://www.tesla.com/en_AU/support/Vehicle-warranty"),
 ("Toyota", "5 years, unlimited km", "Engine and driveline (including the hybrid system) up to 7 years, if serviced as the Warranty and Service Book sets out", "/toyota-extended-warranty/", "Toyota Australia", "https://www.toyota.com.au/discover/toyota-feeling/more-peace-of-mind-from-toyota-warranty-advantage"),
 ("Volkswagen", "5 years, unlimited km", "", "/volkswagen-extended-warranty/", "Volkswagen Australia", "https://volkswagen.com.au/en/owners/warranty.html"),
 ("Volvo", "5 years, unlimited km", "", "/volvo-extended-warranty/", "Volvo Car Australia", "https://volvocars.com/au/l/warranty"),
]

def brand_page():
    rows = "".join(
        f'<tr><td><a href="{page}"><strong>{e(b)}</strong></a></td><td>{e(std)}</td><td>{e(cond) if cond else "None"}</td>'
        f'<td><a href="{url}" target="_blank" rel="noopener">{e(src)}</a></td></tr>'
        for b, std, cond, page, src, url in BRANDS)
    table = ('<div class="ptable-wrap"><table class="ptable"><thead><tr><th scope="col">Brand</th><th scope="col">Standard factory warranty</th>'
             '<th scope="col">Longer warranty and what it needs</th><th scope="col">Source</th></tr></thead><tbody>' + rows + "</tbody></table></div>")
    faqs = [
      ("Which car brands have a 7-year warranty in Australia?",
       "As at 09/12/2026, Kia, MG, GWM and Haval, Skoda and Chery have a 7-year, unlimited-kilometre warranty as standard. Ford gives 7 years on new cars from 1 September 2026 if they are serviced in Ford's dealer network, and Hyundai gives up to 7 years on passenger cars first registered from 1 June 2025 if every scheduled service is done at a Hyundai dealer."),
      ("Which brands go up to 10 years?",
       "Mitsubishi (up to 10 years or 200,000 km), MG (up to 10 years or 250,000 km on eligible private cars) and Nissan (up to 10 years or 300,000 km). Each needs the car serviced at the brand's dealers, on schedule."),
      ("Does the factory warranty carry over when I buy a used car?",
       "It stays with the car until its end date, as long as the car still meets the maker's terms. Check the start date in the service book and, for a conditional warranty, that every service was done where the maker requires."),
      ("What happens if a car was serviced outside the dealer network?",
       "For the conditional warranties in the table, the longer term no longer applies. Hyundai, for example, says eligibility ends from the date a condition is missed. The standard factory warranty still runs to its own end date."),
      ("Can I buy an extended warranty before the factory warranty ends?",
       "Yes. Integrity cover starts the day after the factory warranty ends, because two warranties can't run at the same time. The price and the levels you can choose are set by the car's age and kilometres on the day you buy."),
      ("Is the EV or hybrid battery covered for longer?",
       "Usually, yes. Most brands cover the high-voltage battery for 8 years or 160,000 km, separate from the main warranty, and the terms differ by brand and model. Check the maker's own warranty page for your car."),
    ]
    main = f'''<section class="page-hero">
  <div class="wrap">
    <nav class="crumbs" aria-label="Breadcrumb"><a href="/">Home</a> / <a href="/guides/">Guides</a> / <span aria-current="page">New car warranty by brand</span></nav>
    <h1>New car warranty by brand: how long each lasts in Australia</h1>
    <p>Every major brand's factory warranty in one table, taken from each maker's own warranty page on {CHECKED}. Includes the longer warranties that only apply if the car is serviced at the brand's dealers.</p>
    <div class="hx-actions"><a href="/?start=warranty#quote" class="btn btn-primary btn-lg">See what cover costs after the factory warranty</a></div>
  </div>
</section>
<div class="doc">
<p><b>Short answer:</b> most brands give <b>5 years with unlimited kilometres</b>. Kia, MG, GWM and Haval, Skoda and Chery give 7 years. Porsche gives 3. Ford, Hyundai, MG, Mitsubishi and Nissan give longer cover, up to 10 years, but only while every service is done at their dealers.</p>
{toc([("table","Every brand's warranty"),("conditional","Warranties that depend on dealer servicing"),("used","Buying a used car still under warranty"),("after","When the factory warranty ends"),("faq","Common questions")])}
{section("table", "New car warranty by brand, checked " + CHECKED, table + '<p style="font-size:13.5px;color:var(--muted)">Private use. Commercial, rideshare, rental and taxi use often has a kilometre limit. Electric and hybrid battery warranties are separate and usually longer. Makers change their terms, so check the source link for your car before you rely on it.</p>', True)}
{section("conditional", "Warranties that depend on dealer servicing", '''<p>Some of the longest warranties come with a condition. Ford, Hyundai, MG, Mitsubishi and Nissan give their longer term only if the car is serviced in their dealer network, on schedule. Toyota's 7-year engine and driveline cover asks for servicing as the Warranty and Service Book sets out.</p>
<p>If a service is missed, late or done elsewhere, the longer term no longer applies. The standard warranty still runs to its own end date. Hyundai's terms say eligibility ends from the date a condition is missed, and MG's say the car loses the extended period but may keep standard cover.</p>
<p>That matters when you buy a used car advertised with "10-year warranty". Ask for the service history and check every stamp is from the brand's dealer, on time.</p>''')}
{section("used", "Buying a used car still under warranty", '''<p>The factory warranty runs from the date the car was first registered or delivered, not from the day you buy it. A 2022 car with a 5-year warranty has until 2027, whoever owns it. Check the start date in the service book, or ask a dealer of that brand to look up the car's warranty end date.</p>
<p>Buying from a dealer also gives you the <a href="/statutory-warranty-used-car/">consumer guarantees and any statutory warranty in your state</a>. Buying privately gives you neither, but any factory warranty left still applies. See <a href="/private-sale-car-warranty/">cover after a private sale</a>.</p>''')}
{section("after", "When the factory warranty ends", '''<p>After the factory warranty ends, repairs are paid by you unless the car has another warranty. An Integrity extended warranty can be bought while the factory warranty is still running. Cover then starts the day after it ends, with no gap.</p>
<p>The levels you can choose depend on the car's age and kilometres on the day you buy, so buying before the car passes a level's limit keeps more choice. Prices start at $746 for a year. Every price is on the <a href="/extended-car-warranty/">extended car warranty page</a>, and each brand's page in the table shows its own prices.</p>''')}
{section("faq", "New car warranty by brand: common questions", faq_html(faqs))}
<div class="cta-row"><a href="/?start=warranty#quote" class="btn btn-primary btn-lg">See my price, no phone number needed</a></div>
<p>Related guides: <a href="/dealer-warranty-expiring/">dealer warranty about to expire</a>, <a href="/used-car-buying-checklist/">used car buying checklist</a>, <a href="/what-extended-car-warranty-covers/">what an extended warranty covers</a>, <a href="/hybrid-electric-car-warranty/">hybrid and EV battery cover</a>, <a href="/guides/">all guides</a>.</p>
{DISCLAIMER}
</div>'''
    return dict(path="/new-car-warranty-by-brand/",
                title="New Car Warranty by Brand in Australia (2026) | MyDriveShield",
                desc="Factory warranty for 26 car brands in Australia, from each maker's own site: years, kilometres and the dealer-servicing conditions on 7 and 10-year cover.",
                h1="New car warranty by brand: how long each lasts in Australia", crumb="New car warranty by brand",
                image=BASE + "/img/hero/hatchback-1920.jpg", main=main, faqs=faqs)

# ---------------------------------------------------------------- used car buying checklist
CHECK = [
 ("before", "Before you go", [
   "Run a PPSR search on the VIN at ppsr.gov.au. It costs $2 online and shows money owing, stolen and written-off records.",
   "Compare the asking price with similar cars for sale and a price guide.",
   "Get an insurance quote for the exact car, so the running cost holds no surprise.",
   "Ask the seller for the VIN, rego number and odometer reading before you travel.",
   "Look up the factory warranty end date if the car is under 10 years old; most brands give 5 to 7 years.",
 ]),
 ("papers", "Paperwork to see", [
   "Registration papers in the seller's name, matching their ID and address.",
   "Service history: stamps or invoices with dates and odometer readings, roughly every 12 months or 10,000 to 15,000 km.",
   "VIN on the car matches the rego papers and the PPSR result (check the plate and the windscreen).",
   "Roadworthy or safety certificate where your state requires one, such as a Roadworthy Certificate in Victoria or a Safety Certificate in Queensland.",
   "Receipts for any recent major work, such as a timing belt, clutch or gearbox.",
 ]),
 ("outside", "Outside the car", [
   "Panel gaps even and paint colour matching on every panel (uneven gaps can mean crash repairs).",
   "No rust bubbles around wheel arches, door bottoms, the boot floor and under the car.",
   "Tyres worn evenly across the tread; uneven wear can mean alignment or suspension problems.",
   "Windscreen free of cracks and chips in the driver's view.",
   "All lights, indicators and the brake lights work.",
 ]),
 ("bonnet", "Under the bonnet (engine cold)", [
   "Ask the seller not to start the car before you arrive, so you can hear a cold start.",
   "Oil on the dipstick at the right level and not milky or gritty.",
   "Coolant at the right level, not rusty or oily.",
   "No oil or coolant leaks on the engine or on the ground under it.",
   "Belts and hoses not cracked or perished.",
   "Cold start: no rattle, knocking or blue or white smoke from the exhaust.",
 ]),
 ("inside", "Inside the car", [
   "No warning lights stay on after the engine starts.",
   "Odometer reading matches the service history and the wear on the seats, wheel and pedals.",
   "Air conditioning blows cold, and the heater works.",
   "Windows, locks, mirrors, seat belts, infotainment and reversing camera all work.",
   "No damp carpet or musty smell (signs of a leak or flood damage).",
 ]),
 ("drive", "Test drive (at least 20 minutes)", [
   "Drive at low speed, in traffic and at highway speed.",
   "Gear changes smooth, with no slipping, jerking or delay (manual: clutch bites without slipping).",
   "Car tracks straight; no pull under braking.",
   "Brakes firm, no grinding or shudder.",
   "No knocks over bumps, and no whine or hum that changes with speed.",
   "After the drive, check again for leaks and warning lights.",
 ]),
 ("mechanic", "Before you pay", [
   "Get a pre-purchase inspection from a licensed mechanic or a mobile inspection service.",
   "On a private sale, ask the mechanic to complete a vehicle condition report at the same time if you want an Integrity warranty.",
   "Pay by a traceable method, and get a written receipt with the VIN, price, date and both parties' details.",
   "Transfer the registration within the time your state sets (often 14 days).",
 ]),
]

def checklist_page():
    blocks = []
    for id_, h, items in CHECK:
        lis = "".join(f'<li><label><input type="checkbox"> {e(t)}</label></li>' for t in items)
        blocks.append(section(id_, h, f'<ul class="chk">{lis}</ul>', True))
    faqs = [
      ("What should I check first when buying a used car?",
       "Run a PPSR search on the VIN before you travel. For $2 it shows whether money is owing on the car and whether it is recorded as stolen or written off. A car with finance owing can be repossessed even after you pay for it."),
      ("Is a PPSR check enough?",
       "No. It does not show the amount owing, past owners, the odometer reading or unpaid fines, and the PPSR says its stolen and written-off data is not always up to date. Check the paperwork and the car too, and have a mechanic inspect it."),
      ("Do I get a warranty when I buy a used car privately?",
       "No statutory warranty or consumer guarantees apply to a private sale. Any factory warranty left still applies. You can buy an Integrity warranty on a privately bought car once a licensed mechanic completes a vehicle condition report."),
      ("Should I get a pre-purchase inspection?",
       "A mechanic sees what a test drive misses: leaks under the car, worn suspension parts, fault codes and crash repairs. It costs far less than most of the faults it finds. The choice is yours."),
      ("What service history should a used car have?",
       "Stamps or invoices with dates and odometer readings, about every 12 months or 10,000 to 15,000 km, or as the maker's schedule says. Gaps or a missing book are worth asking about before you agree a price."),
    ]
    main = f'''<section class="page-hero">
  <div class="wrap">
    <nav class="crumbs" aria-label="Breadcrumb"><a href="/">Home</a> / <a href="/guides/">Guides</a> / <span aria-current="page">Used car buying checklist</span></nav>
    <h1>Used car buying checklist: what to check before you pay</h1>
    <p>A step-by-step checklist for buying a used car in Australia, from a dealer or privately. Tick it off on your phone at the inspection, or print it.</p>
    <div class="hx-actions"><button type="button" class="btn btn-primary btn-lg" onclick="document.querySelectorAll('details.more').forEach(function(d){{d.open=true}});window.print()">Print the checklist</button></div>
  </div>
</section>
<div class="doc">
<style>.chk{{list-style:none;padding-left:0}}.chk li{{margin:8px 0}}.chk label{{display:flex;gap:10px;align-items:flex-start;cursor:pointer}}.chk input{{margin-top:5px;width:18px;height:18px;flex:none;accent-color:var(--orange,#F97316)}}@media print{{header,footer,.hx-actions,.cta-row,.toc,#chat,.chat{{display:none!important}}details.more>summary{{list-style:none}}}}</style>
<p><b>Short answer:</b> run a $2 PPSR search on the VIN, check the paperwork matches the car, inspect it cold, test drive it for at least 20 minutes, and have a mechanic look at it before you pay. The full list is below.</p>
{toc([(b[0], b[1]) for b in CHECK] + [("warranty","Warranty after you buy"),("faq","Common questions")])}
{"".join(blocks)}
{section("warranty", "Warranty after you buy", '''<p>From a dealer, the car comes with consumer guarantees, and in some states a statutory warranty. See <a href="/statutory-warranty-used-car/">statutory warranty by state</a>. From a private seller, there is neither.</p>
<p>Any factory warranty left on the car still applies; see <a href="/new-car-warranty-by-brand/">new car warranty by brand</a>. After it, an Integrity extended warranty can cover repairs. On a private purchase you'll need a <a href="/vehicle-condition-report/">vehicle condition report</a> from a licensed mechanic, which can be done at the same visit as the pre-purchase inspection. Prices start at $746 for a year.</p>''', True)}
{section("faq", "Buying a used car: common questions", faq_html(faqs))}
<div class="cta-row"><a href="/?start=warranty#quote" class="btn btn-primary btn-lg">See warranty prices for the car</a></div>
<p>Related guides: <a href="/private-sale-car-warranty/">cover after a private sale</a>, <a href="/statutory-warranty-used-car/">statutory warranty by state</a>, <a href="/extended-warranty-vs-consumer-rights/">a warranty and your consumer rights</a>, <a href="/high-kilometre-car-warranty/">older and high-kilometre cars</a>, <a href="/guides/">all guides</a>.</p>
<p style="font-size:13.5px;color:var(--muted)">PPSR fee and search details from ppsr.gov.au, checked {CHECKED}.</p>
{DISCLAIMER}
</div>'''
    return dict(path="/used-car-buying-checklist/",
                title="Used Car Buying Checklist Australia (Printable) | MyDriveShield",
                desc="Printable used car checklist for Australia: $2 PPSR check, paperwork, inspection, test drive and mechanic check, for dealer and private sales.",
                h1="Used car buying checklist: what to check before you pay", crumb="Used car buying checklist",
                image=BASE + "/img/hero/hatchback-1920.jpg", main=main, faqs=faqs)

# ---------------------------------------------------------------- free roadside with a new car, by brand
CHECKED_RS = "15/12/2026"
# brand, what a new car gets, how it continues, roadside number, our page, source label, source url
ROADSIDE = [
 ("BMW", "3 years from first registration", "Ends after 3 years", "1800 808 111", "/bmw-extended-warranty/", "BMW Australia", "https://www.bmw.com.au/en/service-portal.html"),
 ("BYD", "12 months from delivery", "Ends after 12 months. BYD's page lists no free renewal", "1800 293 288", "/hybrid-electric-car-warranty/", "BYD Australia", "https://bydautomotive.com.au/service-and-warranty"),
 ("Ford", "12 months from the warranty start date", "12 more months after each scheduled service at a participating Ford dealer, while the car is 7 years old or less", "13 3673", "/ford-extended-warranty/", "Ford Australia", "https://www.ford.com.au/owners/service/roadside-assistance/"),
 ("Hyundai", "12 months (24 months on battery electric models)", "Renewed with each scheduled service at a Hyundai dealer, for the life of the car", "1800 186 306", "/hyundai-extended-warranty/", "Hyundai Australia", "https://www.hyundai.com/au/en/owning/myhyundaicare/roadside-support"),
 ("Kia", "12 months", "12 more months with each scheduled service at a Kia dealer, up to 8 years", "131 542", "/kia-extended-warranty/", "Kia Australia", "https://www.kia.com/au/owners/roadside-assist.html"),
 ("Mazda", "Mazda Premium Roadside Assistance, on new Mazdas bought from 1/4/2019. Mazda's page shows it as 5 years", "Ask a Mazda dealer for your car's end date", "1800 034 411", "/mazda-extended-warranty/", "Mazda Australia", "https://www.mazda.com.au/owners/roadside-assistance/"),
 ("MG", "For as long as the car's MG warranty runs", "Ends with the warranty", "1800 64 2277", "/mg-extended-warranty/", "MG Motor Australia", "https://mgmotor.com.au/pages/roadside-assist"),
 ("Mitsubishi", "12 months", "12 more months after each eligible capped price service at a Mitsubishi dealer, up to 10 years on new cars bought from 1/12/2025", "1300 13 12 11", "/mitsubishi-extended-warranty/", "Mitsubishi Motors Australia", "https://www.mitsubishi-motors.com.au/owners/diamond-advantage/roadside-assist.html"),
 ("Nissan", "Bought from 1/1/2025: 1 year. Bought April 2019 to 2024: 5 years", "From 1/1/2025, each scheduled service at a Nissan dealer adds a year, up to 10 years or 300,000 km", "1800 035 035", "/nissan-extended-warranty/", "Nissan Australia", "https://www.nissan.com.au/owners/roadside-assistance.html"),
 ("Subaru", "12 months with your state motoring club, if you opt in when the car is delivered", "Ends after 12 months", "13 11 11", "/subaru-extended-warranty/", "Subaru Australia", "https://www.subaru.com.au/roadside-assistance-program"),
 ("Tesla", "For as long as the new vehicle warranty runs", "Ends with the warranty", "1800 646 952", "/hybrid-electric-car-warranty/", "Tesla Australia", "https://www.tesla.com/ownersmanual/modely/en_au/GUID-9914F959-69CC-4835-ADA2-0970F108FE20.html"),
 ("Toyota", "Not included. Toyota Roadside Assist is a paid membership, from $99 a year", "Renew the membership each year", "1300 832 772", "/toyota-extended-warranty/", "Toyota Australia", "https://www.toyota.com.au/car-insurance/roadside-assistance"),
]

def tel(n):
    return "tel:" + re.sub(r"\D", "", n)

def roadside_brand_page():
    rows = "".join(
        f'<tr><td><a href="{page}"><strong>{e(b)}</strong></a></td><td>{e(new)}</td><td>{e(cont)}</td>'
        f'<td><a href="{tel(num)}" style="white-space:nowrap">{e(num)}</a></td>'
        f'<td><a href="{url}" target="_blank" rel="noopener">{e(src)}</a></td></tr>'
        for b, new, cont, num, page, src, url in ROADSIDE)
    table = ('<div class="ptable-wrap"><table class="ptable"><thead><tr><th scope="col">Brand</th><th scope="col">What a new car gets</th>'
             '<th scope="col">How it continues</th><th scope="col">Roadside number</th><th scope="col">Source</th></tr></thead><tbody>' + rows + "</tbody></table></div>")
    faqs = [
      ("Is roadside assistance free with a new car?",
       "With most brands, yes, for a set time. As at 15/12/2026, BMW includes 3 years, Kia, Ford, Hyundai, Mitsubishi, BYD and Subaru include 12 months, and MG and Tesla include it for as long as the warranty runs. Toyota sells roadside as a paid membership from $99 a year."),
      ("How long does free roadside assistance last?",
       "From 12 months to the full length of the warranty, depending on the brand. Ford, Hyundai, Kia, Mitsubishi and Nissan add another year each time the car has a scheduled service at one of their dealers, up to the limit each brand sets."),
      ("What happens to roadside cover if I service the car somewhere else?",
       "Where the cover is renewed by dealer servicing, it is not renewed by a service done elsewhere. The cover you already have runs to the end of its current period and then stops."),
      ("Does the maker's roadside cover come with a used car?",
       "It usually stays with the car, but only for the time that is left and only if the conditions were met. Ask a dealer of that brand to check the car's roadside end date before you rely on it. Hyundai says any remaining plan should be transferred to the new owner when the car is sold."),
      ("What can I do when the free roadside cover ends?",
       "You can keep servicing at the brand's dealer where that renews it, join your state motoring club, or buy a plan on its own. Our 3 Star plan costs $88 a year and 5 Star costs $154 a year, for any make, and cover starts two working days after payment."),
      ("Which number do I call if I break down?",
       "Call the roadside number for the cover you hold. Each maker's number is in the table. If you are in danger or on a busy road, call 000 first."),
    ]
    main = f'''<section class="page-hero">
  <div class="wrap">
    <nav class="crumbs" aria-label="Breadcrumb"><a href="/">Home</a> / <a href="/guides/">Guides</a> / <span aria-current="page">Free roadside with a new car</span></nav>
    <h1>Free roadside assistance with a new car: what each brand gives and when it stops</h1>
    <p>What 12 car brands include with a new car, how the cover continues, and the number to call, taken from each maker's own page on {CHECKED_RS}.</p>
    <div class="hx-actions"><a href="/roadside-assistance/" class="btn btn-primary btn-lg">See roadside plans from $88 a year</a></div>
  </div>
</section>
<div class="doc">
<p><b>Short answer:</b> most brands include roadside assistance with a new car, for anywhere from <b>12 months to the full warranty</b>. Ford, Hyundai, Kia, Mitsubishi and Nissan add a year each time the car is serviced at their dealers. Toyota does not include it and sells a membership instead.</p>
{toc([("table","Roadside cover by brand"),("renew","Cover that depends on dealer servicing"),("used","Buying a used car"),("after","When the free cover ends"),("faq","Common questions")])}
{section("table", "Free roadside assistance by brand, checked " + CHECKED_RS, table + '<p style="font-size:13.5px;color:var(--muted)">Private buyers. Rental cars, taxis and some fleet cars are often excluded. Makers change their terms, so check the source link for your car before you rely on it. If you are in danger, call 000 first.</p>', True)}
{section("renew", "Cover that depends on dealer servicing", """<p>Five brands in the table start with 12 months and then renew the cover each time the car has a scheduled service at one of their dealers: Ford (while the car is 7 years old or less), Hyundai (for the life of the car), Kia (up to 8 years), Mitsubishi (up to 10 years on new cars bought from 1 December 2025) and Nissan (up to 10 years or 300,000 km on cars bought from 1 January 2025).</p>
<p>The renewal comes from the service. A service done at another workshop, or done late, does not renew it. The cover you already have runs to the end of its current period and then stops.</p>
<p>This is separate from the standard factory warranty. The ACCC says owners can generally use an independent repairer during a manufacturer's warranty, as long as the work is done by qualified staff, to the maker's specifications, with suitable parts. Extras that a maker ties to its own dealers, like these roadside renewals, are a different matter.</p>""")}
{section("used", "Buying a used car: is any roadside cover left?", """<p>The maker's roadside cover runs from the day the car was first registered or delivered, not from the day you buy it. On a used car there may be some left, or none.</p>
<p>Ask a dealer of that brand to look up the car and tell you the roadside end date. Check the service history too: where cover depends on dealer servicing, one missed or outside service can mean it has already ended. The <a href="/used-car-buying-checklist/">used car buying checklist</a> covers the rest of the paperwork.</p>""")}
{section("after", "When the free cover ends", """<p>When the maker's cover ends, a breakdown call-out and tow are paid by you unless you hold another plan. The usual choices are to keep servicing at the brand's dealer where that renews the cover, join your state motoring club, or buy a plan on its own.</p>
<p>Our roadside plans work on any make and don't depend on where the car is serviced. 3 Star costs $88 a year and 5 Star costs $154 a year, across Australia, and cover starts two working days after payment. See <a href="/roadside-assistance/">what each plan includes</a> and <a href="/roadside-assistance-cost/">roadside assistance cost compared</a>.</p>""")}
{section("faq", "Free roadside assistance: common questions", faq_html(faqs))}
<div class="cta-row"><a href="/roadside-assistance/" class="btn btn-primary btn-lg">See roadside plans from $88 a year</a></div>
<p>Related guides: <a href="/new-car-warranty-by-brand/">new car warranty by brand</a>, <a href="/roadside-assistance-cost/">roadside assistance cost compared</a>, <a href="/dealer-warranty-expiring/">dealer warranty about to expire</a>, <a href="/used-car-buying-checklist/">used car buying checklist</a>, <a href="/guides/">all guides</a>.</p>
{DISCLAIMER}
</div>'''
    return dict(path="/new-car-roadside-assistance-by-brand/",
                title="Free Roadside Assistance With a New Car, by Brand | MyDriveShield",
                desc="What 12 car brands include for roadside assistance on a new car in Australia, how long it lasts, what renews it and the number to call. From each maker's site.",
                h1="Free roadside assistance with a new car: what each brand gives and when it stops", crumb="Free roadside with a new car",
                image=BASE + "/img/hero/hatchback-1920.jpg", main=main, faqs=faqs)

# ---------------------------------------------------------------- is an extended car warranty worth it
# level, eligibility, per-claim limit, 1 year, 5 years (Absolute, Category 1, Integrity Retail Pricelist V2.0)
WORTH = [
 ("Level 1", "Up to 15 years and under 220,000 km", "$2,000", "$746", "$1,478"),
 ("Level 2", "Up to 12 years and under 180,000 km", "$5,000", "$1,032", "$1,835"),
 ("Level 3", "Up to 10 years and under 140,000 km", "$8,000", "$1,353", "$2,192"),
 ("Level 4", "Up to 8 years and under 120,000 km", "The car's market value", "$1,567", "$2,460"),
]

def worth_it_page():
    rows = "".join(f"<tr><td><strong>{e(l)}</strong></td><td>{e(el)}</td><td>{e(lim)}</td><td>{e(y1)}</td><td>{e(y5)}</td></tr>" for l, el, lim, y1, y5 in WORTH)
    table = ('<div class="ptable-wrap"><table class="ptable"><thead><tr><th scope="col">Absolute Warranty</th><th scope="col">Car must be</th>'
             '<th scope="col">Limit per claim</th><th scope="col">1 year</th><th scope="col">5 years</th></tr></thead><tbody>' + rows + "</tbody></table></div>")
    faqs = [
      ("Is an extended car warranty worth it?",
       "It depends on four things: the price, the limit per claim, what repairs your car is likely to need, and the rights you already have for free. A warranty pays more than it costs only if approved claims during the term add up to more than the price. We give the facts; the decision is yours."),
      ("How much does an extended car warranty cost?",
       "An Integrity Absolute Warranty for a mainstream car costs from $746 for 1 year and from $1,478 for 5 years, including GST. Higher levels with higher claim limits cost more, and 4WD and AWD vehicles have a $110 surcharge."),
      ("What does an extended warranty not cover?",
       "Accidents, theft, wear and tear, faults that existed before you bought the car, and repairs started before the claim was authorised. Any amount above the limit per claim is paid by you."),
      ("Do I already have rights without buying a warranty?",
       "Often, yes. A car may still have factory warranty left. A car bought from a licensed dealer comes with the consumer guarantees, and in some states a statutory warranty. An extended warranty is optional and can't replace or take away those rights."),
      ("Can I cancel if I change my mind?",
       "Yes. You get a full refund within 30 days of purchase if no claim has been paid. After that the refund is pro rata, less any claims paid and a $62.50 administration fee."),
      ("Is an extended warranty the same as car insurance?",
       "No. A warranty pays for eligible repairs when a covered part breaks down. Car insurance covers damage from events such as accidents, theft, fire and flood. Integrity decides each warranty claim under the terms in the PDS."),
    ]
    main = f'''<section class="page-hero">
  <div class="wrap">
    <nav class="crumbs" aria-label="Breadcrumb"><a href="/">Home</a> / <a href="/guides/">Guides</a> / <span aria-current="page">Is an extended warranty worth it?</span></nav>
    <h1>Is an extended car warranty worth it? The costs, limits and exclusions side by side</h1>
    <p>What a warranty costs, the most it pays per claim, what it never pays for, and the free rights you may already have. Facts only, so you can weigh it for your own car.</p>
    <div class="hx-actions"><a href="/?start=warranty#quote" class="btn btn-primary btn-lg">See my price, no phone number needed</a></div>
  </div>
</section>
<div class="doc">
<p><b>Short answer:</b> it depends on four things: the <b>price</b>, the <b>limit per claim</b>, the repairs your car is likely to need, and the <b>rights you already have for free</b>. A warranty pays more than it costs only if approved claims during the term add up to more than the price. We can't tell you whether to buy. The facts are below.</p>
{toc([("cost","What it costs and the most it pays"),("sum","The sum to do"),("free","What you may already have for free"),("nothing","When a warranty pays nothing"),("ask","Questions to ask before buying any warranty"),("faq","Common questions")])}
{section("cost", "What it costs and the most it pays", table + """<p style="font-size:13.5px;color:var(--muted)">Integrity Absolute Warranty, Category 1 (most Toyota, Mazda, Ford, Hyundai, Kia and other mainstream cars). Prices include GST. 4WD and AWD vehicles have a $110 surcharge. Other categories and products cost more or less; every price is on the <a href="/extended-car-warranty/">extended car warranty page</a>.</p>
<p>The limit per claim matters as much as the price. Example: Integrity approves a $5,900 gearbox repair. On Level 2 it pays $5,000 and you pay $900. On Level 3 it pays the full $5,900. There is no upfront excess.</p>""", True)}
{section("sum", "The sum to do", """<p>Over the term, a warranty pays more than it costs only if the approved claims add up to more than the price. On Level 1 for one year, that is approved repairs above $746.</p>
<p>Three things move that sum:</p>
<ul><li><b>The car.</b> Its age, kilometres, service history and what its major parts cost to repair. A mechanic who knows the model can tell you what tends to fail and what it costs.</li>
<li><b>The limit.</b> A repair bigger than the limit is only part paid, so compare the limit with the cost of the big repairs on your car, such as the engine, gearbox or turbo.</li>
<li><b>Your savings.</b> Whether you could pay for a large repair from savings is part of the picture, and only you know that.</li></ul>
<p>No one can know in advance whether a part will fail, so no one can honestly promise a warranty will or won't pay for itself.</p>""")}
{section("free", "What you may already have for free", """<p>Check these before you pay for anything:</p>
<ul><li><b>Factory warranty.</b> Most brands give 5 to 7 years, and it stays with the car. See <a href="/new-car-warranty-by-brand/">new car warranty by brand</a>. An Integrity warranty can be bought while it is running, but cover starts the day after it ends.</li>
<li><b>Statutory warranty.</b> In some states a licensed dealer must give one on a used car that is under set age and kilometre limits. See <a href="/statutory-warranty-used-car/">statutory warranty by state</a>.</li>
<li><b>Consumer guarantees.</b> A car bought from a dealer must be of acceptable quality for its age and price, for a reasonable time. See <a href="/extended-warranty-vs-consumer-rights/">a warranty and your consumer rights</a>.</li></ul>
<p>The ACCC notes that extended warranties are optional and can't replace or take away your automatic rights. A car bought privately has no statutory warranty and generally no consumer guarantee from the seller, so those free protections don't apply there.</p>""")}
{section("nothing", "When a warranty pays nothing", """<p>Every warranty has exclusions. With Integrity's, a claim is not paid when:</p>
<ul><li>the fault was already there when you bought the car</li>
<li>the part has worn out in normal use, such as brake pads, clutch linings, tyres and timing belts</li>
<li>the repair was started before Integrity authorised it</li>
<li>servicing is more than 30 days or 1,000 km overdue, which makes the warranty inactive</li>
<li>the damage came from an accident, theft, fire or flood, which is what car insurance is for</li></ul>
<p>The full list is in the PDS. See <a href="/what-extended-car-warranty-covers/">what a warranty covers and the 5 reasons claims get refused</a>.</p>""")}
{section("ask", "Questions to ask before buying any warranty", """<p>These apply to any provider. Our answers for Integrity's warranties are alongside.</p>
<ul><li><b>What is the most it pays per claim?</b> From $2,000 to the car's market value, by level.</li>
<li><b>Which parts are covered?</b> Absolute covers the parts the manufacturer's warranty covered, except the exclusions in the PDS. Endurance covers 20 named components.</li>
<li><b>Is there an excess?</b> No upfront excess. You pay anything above the approved amount or the limit.</li>
<li><b>Is there a waiting period?</b> No.</li>
<li><b>Where can I service the car?</b> Any licensed mechanical workshop, on schedule. Keep every invoice.</li>
<li><b>Who decides a claim?</b> Integrity Car Care, under the terms in the PDS. Call before any repair starts.</li>
<li><b>Can I cancel?</b> Full refund within 30 days if no claim has been paid. After that, pro rata less claims paid and a $62.50 administration fee.</li>
<li><b>Can I see the price first?</b> Yes. Every price is published, and the online quote shows yours before you enter any contact details.</li></ul>""")}
{section("faq", "Is an extended warranty worth it: common questions", faq_html(faqs))}
<div class="cta-row"><a href="/?start=warranty#quote" class="btn btn-primary btn-lg">See my price, no phone number needed</a></div>
<p>Related guides: <a href="/what-extended-car-warranty-covers/">what a warranty covers</a>, <a href="/extended-warranty-vs-consumer-rights/">a warranty and your consumer rights</a>, <a href="/best-extended-car-warranty-australia/">warranty options compared</a>, <a href="/high-kilometre-car-warranty/">older and high-kilometre cars</a>, <a href="/guides/">all guides</a>.</p>
{DISCLAIMER}
</div>'''
    return dict(path="/is-extended-car-warranty-worth-it/",
                title="Is an Extended Car Warranty Worth It? Costs and Limits | MyDriveShield",
                desc="What an extended car warranty costs in Australia, the most it pays per claim, what it never covers and the free rights you already have. Facts, not advice.",
                h1="Is an extended car warranty worth it? The costs, limits and exclusions side by side", crumb="Is an extended warranty worth it?",
                image=BASE + "/img/hero/hatchback-1920.jpg", main=main, faqs=faqs)

# ---------------------------------------------------------------- guides hub
HUB = [
 ("Buying a used car", [("/used-car-buying-checklist/","Used car buying checklist"),("/private-sale-car-warranty/","Warranty after a private sale"),("/vehicle-condition-report/","Vehicle condition report"),("/statutory-warranty-used-car/","Statutory warranty by state"),("/used-car-warranty-nsw/","Used car warranty NSW"),("/used-car-warranty-vic/","Used car warranty VIC"),("/used-car-warranty-wa/","Used car warranty WA"),("/extended-warranty-vs-consumer-rights/","A warranty and your consumer rights")]),
 ("Car warranties explained", [("/extended-car-warranty/","Extended car warranty: every price"),("/new-car-warranty-by-brand/","New car warranty by brand"),("/is-extended-car-warranty-worth-it/","Is an extended warranty worth it?"),("/best-extended-car-warranty-australia/","Warranty options compared"),("/what-extended-car-warranty-covers/","What a warranty covers"),("/dealer-warranty-expiring/","Dealer warranty about to expire"),("/high-kilometre-car-warranty/","Older and high-kilometre cars"),("/hybrid-electric-car-warranty/","Hybrid and EV warranty"),("/ute-4wd-extended-warranty/","Ute and 4WD warranty"),("/integrity-car-care-warranty/","Integrity Car Care warranty"),("/endurance-warranty/","Endurance Warranty"),("/car-warranty-claim-process/","How to make a claim")]),
 ("Warranty by car brand", None),
 ("Caravans, boats and more", [("/caravan-warranty/","Caravan"),("/motorhome-warranty/","Motorhome"),("/motorbike-warranty/","Motorbike"),("/boat-warranty/","Boat"),("/jet-ski-warranty/","Jet ski"),("/truck-warranty/","Truck"),("/machinery-warranty/","Machinery")]),
 ("Roadside assistance", [("/roadside-assistance/","Roadside assistance plans"),("/roadside-assistance-cost/","Roadside assistance cost compared"),("/new-car-roadside-assistance-by-brand/","Free roadside with a new car, by brand")] + [(f"/roadside-assistance-{k}/", f"Roadside assistance {k.upper()}") for k in ["nsw","vic","qld","sa","wa","tas","nt","act"]]),
]

def hub_page():
    makes = sorted({(page, b) for b, _, _, page, _, _ in BRANDS if page.endswith("-extended-warranty/")}, key=lambda x: x[1])
    out = []
    for h, links in HUB:
        links = links or [(p, b) for p, b in makes]
        missing = [p for p, _ in links if not os.path.exists(p.strip("/") + "/index.html")]
        assert not missing, missing
        out.append(f'<h2>{e(h)}</h2><ul>' + "".join(f'<li><a href="{p}">{e(t)}</a></li>' for p, t in links) + "</ul>")
    main = f'''<section class="page-hero">
  <div class="wrap">
    <nav class="crumbs" aria-label="Breadcrumb"><a href="/">Home</a> / <span aria-current="page">Guides</span></nav>
    <h1>Guides: buying a used car, warranties and roadside assistance</h1>
    <p>Plain-English guides with real prices and the rules that matter, for buyers and owners across Australia.</p>
  </div>
</section>
<div class="doc">
{"".join(out)}
{DISCLAIMER}
</div>'''
    return dict(path="/guides/", title="Car Warranty and Used Car Guides | MyDriveShield",
                desc="Every MyDriveShield guide in one place: used car buying, factory and extended warranties by brand, caravans and boats, and roadside assistance by state.",
                h1="Guides: buying a used car, warranties and roadside assistance", crumb="Guides",
                image=BASE + "/img/hero/hatchback-1920.jpg", main=main, faqs=[], article=False)

# ---------------------------------------------------------------- render
def render(shell, p, published, modified):
    url = BASE + p["path"]
    t = re.sub(r'<main id="main">.*?</main>', lambda m: '<main id="main">\n' + p["main"] + "\n</main>", shell, count=1, flags=re.S)
    t = re.sub(r"<title>[^<]*</title>", lambda m: "<title>" + e(p["title"], quote=False) + "</title>", t, count=1)
    for pat, val in [(r'(<meta name="description" content=")[^"]*', p["desc"]), (r'(<meta property="og:description" content=")[^"]*', p["desc"]),
                     (r'(<meta property="og:title" content=")[^"]*', p["title"]), (r'(<link rel="canonical" href=")[^"]*', url),
                     (r'(<meta property="og:url" content=")[^"]*', url), (r'(<meta property="og:image" content=")[^"]*', p["image"])]:
        t = re.sub(pat, lambda m: m.group(1) + e(val, quote=True), t, count=1)
    t = re.sub(r'<script type="application/ld\+json">.*?</script>\n?', "", t, flags=re.S)
    crumbs = [{"@type": "ListItem", "position": 1, "name": "Home", "item": BASE + "/"}]
    if p["path"] != "/guides/":
        crumbs.append({"@type": "ListItem", "position": 2, "name": "Guides", "item": BASE + "/guides/"})
    crumbs.append({"@type": "ListItem", "position": len(crumbs) + 1, "name": p["crumb"], "item": url})
    ld = [{"@context": "https://schema.org", "@type": "BreadcrumbList", "itemListElement": crumbs}]
    if p["faqs"]:
        ld.append({"@context": "https://schema.org", "@type": "FAQPage", "mainEntity": [
            {"@type": "Question", "name": q, "acceptedAnswer": {"@type": "Answer", "text": a}} for q, a in p["faqs"]]})
    blocks = '<script type="application/ld+json">' + json.dumps(ld, ensure_ascii=False) + "</script>\n"
    if p.get("article", True):
        art = {"@context": "https://schema.org", "@type": "Article", "headline": p["h1"], "description": p["desc"], "url": url,
               "mainEntityOfPage": url, "datePublished": published, "dateModified": modified, "inLanguage": "en-AU",
               "author": ORG, "publisher": ORG, "image": p["image"]}
        blocks += '<script type="application/ld+json">' + json.dumps(art, ensure_ascii=False) + "</script>\n"
    else:
        blocks += '<script type="application/ld+json">' + json.dumps({"@context": "https://schema.org", "@type": "CollectionPage", "name": p["h1"], "url": url, "inLanguage": "en-AU", "publisher": {"@id": BASE + "/#organization"}}, ensure_ascii=False) + "</script>\n"
    return t.replace("</head>", blocks + "</head>", 1)

if __name__ == "__main__":
    today = sys.argv[1]
    shell = open("dealer-warranty-expiring/index.html", encoding="utf-8").read()
    for make in (brand_page, checklist_page, roadside_brand_page, worth_it_page, hub_page):
        p = make()
        assert len(p["desc"]) <= 160, (p["path"], len(p["desc"]))
        path = p["path"].strip("/") + "/index.html"
        published = today
        if os.path.exists(path):
            m = re.search(r'"datePublished": "([0-9-]+)"', open(path, encoding="utf-8").read())
            if m: published = m.group(1)
        os.makedirs(os.path.dirname(path), exist_ok=True)
        if os.path.exists(path):
            # a page whose content has not changed keeps its last-modified date
            old = open(path, encoding="utf-8").read()
            m = re.search(r'"dateModified": "([0-9-]+)"', old)
            if m and render(shell, p, published, m.group(1)) == old:
                print("unchanged", p["path"]); continue
        open(path, "w", encoding="utf-8").write(render(shell, p, published, today))
        print("built", p["path"])
