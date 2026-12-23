const CONFIG = {
  STRIPE_PK: 'pk_live_51Tm4jMDGdlEAcSBwrosEcx9f5IYiW04BtT5TT2zmnp5klHlMtDxhBi1EgLfT0H9V2IGxHqPctQ0fljQ3tPdaMXDA008FZ69ZuB',
  N8N_CREATE_INTENT: 'https://layden.app.n8n.cloud/webhook/driveshield-create-intent',
  N8N_PARTNER_LEAD:  'https://layden.app.n8n.cloud/webhook/driveshield-partner-lead',
  N8N_UPLOAD:        'https://layden.app.n8n.cloud/webhook/driveshield-upload',
  N8N_STAFF:         'https://layden.app.n8n.cloud/webhook/driveshield-staff',
  N8N_SAVE_QUOTE:    'https://layden.app.n8n.cloud/webhook/driveshield-save-quote',
  SAVE_QUOTE_ON:     true    // n8n: MDS - Saved quotes and unfinished checkouts (Bb9R0QzfEg7MuzrL)
};
if(!CONFIG.SAVE_QUOTE_ON) document.documentElement.classList.add('no-save-quote');

// === PRICING DATA ===
// Source: Integrity Car Care — Absolute Retail Pricelist V2.0 (prices current as at 29/07/2026).
// ABSOLUTE[category][level] = [1yr, 2yr, 3yr, 4yr, 5yr]. null = POA.
const ABSOLUTE = {
  1:{1:[746,916,1103,1291,1478],   2:[1032,1255,1478,1657,1835],  3:[1353,1567,1782,2005,2192],  4:[1567,1782,1996,2228,2460]},
  2:{1:[1496,1728,1951,2255,2550], 2:[1889,2112,2326,2621,2907],  3:[2219,2433,2648,2960,3264],  4:[2433,2648,2871,3157,3442]},
  3:{1:[2371,2701,3032,3416,3800], 2:[2764,3085,3407,3782,4157],  3:[3192,3942,4692,5407,6121],  4:[3621,4746,5389,6291,7192]},
  4:{1:[3085,3433,3960,4380,4800], 2:[3469,3800,4326,4728,5166],  3:[4005,4585,5398,6282,6960],  4:null}
};
const CLAIM_LIMIT = {1:'$2,000', 2:'$5,000', 3:'$8,000', 4:'Market value'};
// Level qualification (at date of purchase): [max vehicle age yrs, max odometer km]
const LEVEL_QUAL = {1:[15,220000], 2:[12,180000], 3:[10,140000], 4:[8,120000]};
const ROADSIDE = { star3:[88,176,264,352,440], star5:[154,300,398,510,610] };
// ENDURANCE per Integrity Endurance Retail Pricelist V2.0 (flat price, no vehicle category). Terms 12 / 36 / 60 months.
const ENDURANCE = { 1:{1:746,3:942,5:1121}, 2:{1:942,3:1300,5:1478}, 3:{1:1308,3:1541,5:1933}, 4:{1:1657,3:1933,5:2291} };
// Option qualification: [max age yrs, max km]. Option 1 has no limits.
const END_QUAL = { 1:[999,Infinity], 2:[15,200000], 3:[10,160000], 4:[8,120000] };
// Claim limits: [engine/gearbox/diff/turbo, all other listed components]
const END_LIMIT = { 1:['$2,000','$750'], 2:['$3,000','$1,250'], 3:['$5,000','$1,500'], 4:['$7,000','$2,500'] };
// Total Cover V1.1 retail (IITOC V1.2 PDS). Levels 1-3, terms 1-5 yrs. Plus (battery) for hybrid/EV only. null = POA
const TOTAL_STD = {
  1:{1:[1032,1255,1478,1657,1835], 2:[1353,1567,1782,2005,2192], 3:[1567,1782,1996,2228,2460]},
  2:{1:[1889,2112,2326,2621,2901], 2:[2219,2433,2648,2960,3264], 3:[2433,2648,2871,3157,3442]},
  3:{1:[2764,3085,3407,3782,4157], 2:[3133,4001,4692,5407,6121], 3:[3621,4746,5389,6291,7192]},
  4:{1:[3469,3800,4326,4728,5166], 2:[4005,4585,5398,6282,6960], 3:null}
};
const TOTAL_PLUS = {
  3:{1:[2960,3407,3835,4300,4746], 2:[3389,4264,5121,5925,6710], 3:[3817,5067,5817,6808,7782]},
  4:{1:[3666,4121,4755,5246,5755], 2:[4201,4907,5826,6800,7550], 3:null}
};
const TC_QUAL = {1:[12,180000], 2:[10,140000], 3:[8,120000]};
const TC_LIMIT = {1:'$5,000', 2:'$8,000', 3:'Market value'};
// EV warranty V1.0 retail (IEVWI V1.1 PDS). Terms 1, 3 or 5 yrs
const EVP = { electric:{A:[594,791,987], C:[1094,1291,1469], D:[1451,1648,1826]}, hybrid:{A:[1094,1291,1469], C:[1594,1791,1969], D:[1951,2291,2469]} };
const EV_QUAL = {A:[999,Infinity], C:[15,200000], D:[10,160000]};
const EV_LIMIT = {A:['$1,000','$350'], C:['$3,000','$1,250'], D:['$5,000','$1,500']};
const EV_IDX = {1:0, 3:1, 5:2};
function isHev(){ return state.fuel==='hybrid' || state.fuel==='ev'; }
function vehAgeKm(){ if(!state.year || !state.odo) return null; return [new Date().getFullYear() - parseInt(state.year,10), parseInt(state.odo,10)]; }
// Integrity's system (Aspire) sells a level one year and 10% of kilometres past its published limit, and takes an application beyond that.
// Tested in Aspire on 23/12/2026 across makes, price categories, products and asset types. To go back to the published limits set these to 0 and 1.
const AGE_OVER = 1, KM_OVER = 1.1;
function fitsLimit(q, ak){ return ak[0] <= q[0] + AGE_OVER && ak[1] <= Math.round(q[1] * KM_OVER); }
function overPublished(q, ak){ return ak[0] > q[0] || ak[1] > q[1]; }
function tcTable(){ return (state.tcPlus && isHev() && TOTAL_PLUS[state.cat]) ? TOTAL_PLUS : TOTAL_STD; }
function tcAvailable(n){
  const row = tcTable()[state.cat] && tcTable()[state.cat][n];
  const ak = vehAgeKm(); if(!ak) return !!row;
  return !!row && fitsLimit(TC_QUAL[n], ak);
}
function tcQualifies(){ const ak = vehAgeKm(); return !ak || fitsLimit(TC_QUAL[1], ak); }
function updateTcAvail(pickBest){
  const plusOk = isHev() && !!TOTAL_PLUS[state.cat];
  if(!plusOk) state.tcPlus = false;
  const pr = document.getElementById('tc-plus-row'); if(pr) pr.style.display = plusOk ? 'block' : 'none';
  document.getElementById('tcp0').classList.toggle('selected', !state.tcPlus);
  document.getElementById('tcp1').classList.toggle('selected', !!state.tcPlus);
  let lastOk = 0;
  for(let n=1;n<=3;n++){ const ok = tcAvailable(n); document.getElementById('tl'+n).classList.toggle('disabled', !ok); if(ok) lastOk = n; }
  document.getElementById('tc-poa-note').style.display = (state.cat===4 && tcQualifies() && vehAgeKm() && fitsLimit(TC_QUAL[3], vehAgeKm())) ? 'block' : 'none';
  const none = lastOk === 0;
  const isTc = state.product==='totalcover';
  document.getElementById('tc-none-note').style.display = (isTc && none) ? 'block' : 'none';
  document.getElementById('totalcover-duration').style.display = (isTc && !none) ? 'block' : 'none';
  if(isTc) document.getElementById('next2').style.display = none ? 'none' : 'inline-flex';
  if(!none){ if(pickBest || !tcAvailable(state.tlevel)) selectTcLevel(lastOk); else selectTcLevel(state.tlevel); }
}
function selectTcLevel(n){
  if(!tcAvailable(n)) return;
  state.tlevel = n;
  for(let i=1;i<=3;i++) document.getElementById('tl'+i).classList.toggle('selected', i===n);
  updatePrices();
}
function setTcPlus(b){ state.tcPlus = !!b && isHev(); updateTcAvail(false); updatePrices(); }
function evAvailable(pl){ const ak = vehAgeKm(); if(!ak) return true; return fitsLimit(EV_QUAL[pl], ak); }
function updateEvAvail(pickBest){
  let best = 'A';
  ['A','C','D'].forEach(pl=>{ const ok = evAvailable(pl); document.getElementById('ev'+pl).classList.toggle('disabled', !ok); if(ok) best = pl; });
  if(pickBest || !evAvailable(state.evplan)) selectEvPlan(best); else selectEvPlan(state.evplan);
}
function selectEvPlan(pl){
  if(!evAvailable(pl)) return;
  state.evplan = pl;
  ['A','C','D'].forEach(x=>document.getElementById('ev'+x).classList.toggle('selected', x===pl));
  updatePrices();
}
// Car first: show which warranties this car qualifies for, from the age and kilometre limits in each price list.
function productAvail(){
  return {
    absolute: [1,2,3,4].some(levelAvailable),
    totalcover: [1,2,3].some(tcAvailable),
    ev: isHev() && ['A','C','D'].some(evAvailable),
    endurance: [1,2,3,4].some(endOptionAvailable)
  };
}
// Which warranties are shown for this car. Fuel, age and kilometres decide; the customer is not asked to rule products out.
// Petrol/diesel: Absolute, Endurance. Hybrid/electric: Total Cover, EV, Endurance; Absolute only when the car is outside Total Cover's limits.
// Staff quotes and pay links are not narrowed: staff can quote any warranty the car qualifies for, and a quoted warranty always stays on screen.
function productShown(){
  const a = productAvail(), hev = isHev();
  const open = !!(typeof staffMode!=='undefined' && staffMode) || !!window.mdsPayLink;
  const s = { absolute:a.absolute, totalcover:a.totalcover, ev:a.ev, endurance:a.endurance };
  if(!open){
    if(!hev) s.totalcover = false;
    if(hev && a.totalcover) s.absolute = false;
  }
  if(window.mdsPayLink && s[state.product]===false) s[state.product] = true;
  return s;
}
function refreshProductChoice(){
  const keys = ['absolute','totalcover','ev','endurance'], sh = productShown();
  const known = !!(state.year && state.odo);
  keys.forEach(k => {
    const c = document.getElementById('ps-'+k), f = document.getElementById('psfit-'+k); if(!c) return;
    c.classList.toggle('ps-hidden', !sh[k]);
    c.classList.remove('unavail'); c.style.order = 0;
    if(f){ f.className = 'ps-fit'; f.textContent = ''; }
  });
  const el = document.getElementById('ps-car');
  if(el){
    const name = [state.year, state.make, state.model].filter(Boolean).join(' ');
    const km = state.odo ? ', ' + Number(state.odo).toLocaleString('en-AU') + ' km' : '';
    const fuel = state.fuel==='ev' ? ', electric' : state.fuel==='hybrid' ? ', hybrid' : ', petrol or diesel';
    const n = keys.filter(k => sh[k]).length;
    el.textContent = (name && known) ? name + km + fuel + ': ' + (n===1 ? '1 warranty is' : n + ' warranties are') + ' available for this car.' : '';
  }
  const rs = document.getElementById('ps-roadside'); if(rs) rs.style.order = 2;
  // If the selected warranty is not shown for this car, move to the first one that is (fixed order, not a recommendation).
  if(keys.includes(state.product) && !sh[state.product]){
    const first = (isHev() ? ['totalcover','absolute','ev','endurance'] : ['absolute','endurance']).find(k => sh[k]);
    if(first) selectProduct(first);
  }
}
function syncHevProducts(){
  const ev = document.getElementById('ps-ev'); if(ev) ev.style.display = isHev() ? '' : 'none';
  if(state.product==='ev' && !isHev()) selectProduct('absolute');
}
function pickFuel(v){
  const el = document.getElementById('v-fuel'); if(!el) return;
  el.value = v; state.fuelManual = true;
  const fo = document.getElementById('fuel-opts'), fe = document.getElementById('fuel-opts-err');
  if(fe) fe.remove(); if(fo) fo.removeAttribute('aria-invalid');
  recalcCategory();
}
// No answer is assumed: petrol is only treated as chosen once the customer picks it (or a quote link carries it).
function fuelChosen(){ const el = document.getElementById('v-fuel'); return !!state.fuelManual || !!(el && el.value!=='ice'); }
function syncFuelButtons(){
  const el = document.getElementById('v-fuel'); if(!el) return;
  document.querySelectorAll('.fuel-opt').forEach(b => b.setAttribute('aria-checked', (fuelChosen() && b.dataset.fuel===el.value) ? 'true' : 'false'));
}
const AWD_SURCHARGE = 110;

// Make → default category
const MAKE_CAT = {
  'ABARTH':3,'ALFA ROMEO':2,'ASTON MARTIN':4,'AUDI':2,'BENTLEY':4,'BMW':2,
  'CADILLAC':3,'CATERHAM':3,'CHERY':2,'CHEVROLET':3,'CHRYSLER':2,'CITROEN':2,
  'DODGE':3,'FERRARI':4,'FIAT':2,'FORD':1,'GENESIS':2,'GREAT WALL':1,
  'GWM':1,'HAVAL':1,'HOLDEN':1,'HONDA':1,'HSV':2,'HUMMER':3,
  'HYUNDAI':1,'INFINITI':2,'INEOS':2,'ISUZU':1,'JAGUAR':2,'JEEP':2,
  'KIA':1,'KOENIGSEGG':4,'LAMBORGHINI':4,'LAND ROVER':3,'LDV':1,'LEXUS':2,
  'LOTUS':4,'MAHINDRA':2,'MASERATI':4,'MAZDA':1,'MCLAREN':4,'MERCEDES-BENZ':2,
  'MG':1,'MINI':2,'MITSUBISHI':1,'MORGAN':3,'NISSAN':1,'OPEL':2,
  'PEUGEOT':2,'PORSCHE':4,'PROTON':1,'RAM':3,'RENAULT':2,'ROLLS-ROYCE':4,
  'SAAB':2,'SKODA':2,'SMART':3,'SSANGYONG':2,'SUBARU':1,'SUZUKI':1,
  'TATA':2,'TESLA':4,'TOYOTA':1,'VOLKSWAGEN':2,'VOLVO':2,'ZX AUTO':3,
  // Added 28/10/2026 from IABSI V3.5 Appendix A
  'ALPINA':4,'ELFIN':3,'FOTON':2,'FPV':2,'FUSO':2,'GEELY':2,'GMC':4,'HINO':2
};
// Makes sold in Australia only as EVs or plug-in hybrids. Value: models that are plug-in hybrids (Category 3); all others are electric (Category 4).
// Mild hybrids (48-volt or 12-volt): Integrity prices every hybrid as Category 3, mild or not (Maria, 02/12/2026; Redbook decides in Aspire).
const MILD_HYBRID = { 'MAZDA':/\bCX-?\s?(60|90)\b/i, 'VOLVO':/\bB\s?[3-6]\b/i };
const HYBRID_WORD = /\b(hybrid|mhev|phev|hev|e-?power)\b/i;
const EV_ONLY_MAKES = { 'BYD':/SEALION\s?6|SHARK|TANG\s?DM/i, 'POLESTAR':/(?!)/, 'ZEEKR':/(?!)/, 'XPENG':/(?!)/, 'LEAPMOTOR':/(?!)/, 'DEEPAL':/(?!)/ };

// Model / fuel exceptions per Integrity Absolute booklet IABSI V3.5, Appendix A.
// Tested against the model text the customer types (case-insensitive). First match wins.
const MODEL_CAT = {
  'ALFA ROMEO':[[/\b4C\b/i,4]],
  'AUDI':[[/\bR8\b/i,4],[/\bRS\s?\d|\bRS\b/i,4],[/\bSQ\s?\d/i,4],[/\bA7\b/i,3],[/\bA8\b/i,3],[/ALLROAD/i,3],[/\bQ7\b/i,3],[/\bQ8\b/i,3],[/\bS\s?[1-8]\b/i,3],[/\bTT\b/i,3]],
  'BMW':[[/\b7\s?SERIES\b|\b7[0-9]{2}\s?[A-Z]*\b/i,3],[/\b8\s?SERIES\b|\b8[0-9]{2}\s?[A-Z]*\b/i,3],[/\bI\s?[0-9X]/i,3],[/\bM\s?[0-9]\b|\bM\s?SERIES|\bX[0-9]\s?M\b/i,3],[/\bX7\b/i,3],[/\bX8\b/i,3]],
  'CHEVROLET':[[/CORVETTE/i,4]],
  'CHRYSLER':[[/\bSRT\b/i,3]],
  'DODGE':[[/CHALLENGER/i,4],[/VIPER/i,4]],
  'FORD':[[/\bF-?\s?(150|250|350|450)\b|F-?TRUCK/i,4],[/RAPTOR/i,3],[/MUSTANG/i,'mustang'],[/\bRS\b/i,2],[/TRANSIT/i,2]],
  'HONDA':[[/\bNSX\b/i,4]],
  'HYUNDAI':[[/\bN\b|\bN\s?LINE|\bI30\s?N|\bI20\s?N|\bKONA\s?N/i,2]],
  'ISUZU':[[/\bNPR\b/i,2]],
  'JAGUAR':[[/\bF[\s-]?TYPE\b/i,3],[/\bSVR\b/i,3]],
  'JEEP':[[/\bSRT\b|TRACKHAWK/i,3]],
  'LAND ROVER':[[/DISCOVERY\s?SPORT/i,2],[/EVOQUE/i,2],[/FREELANDER/i,2]],
  'LEXUS':[[/\bLFA\b/i,4],[/\bF\s?SPORT\b/i,2],[/\b(IS|RC|GS)\s?F\b/i,3]],
  'MERCEDES-BENZ':[[/AMG\s?GT\b/i,4],[/G\s?63/i,4],[/MAYBACH/i,4],[/\bSL\s?[0-9]|\bSL\b/i,4],[/\bAMG\b|\b[A-Z]{1,3}\s?63\b|\b[A-Z]{1,3}\s?43\b|\b[A-Z]{1,3}\s?45\b|\b[A-Z]{1,3}\s?53\b|\b[A-Z]{1,3}\s?55\b/i,3],[/\bS\s?[0-9]{3}|\bS[\s-]?CLASS/i,3]],
  'MITSUBISHI':[[/EVOLUTION|\bEVO\b/i,2],[/FUSO/i,2]],
  'NISSAN':[[/GT-?R\b/i,4],[/\b(350|370|400)\s?Z\b|\bZ\b/i,2]],
  'PORSCHE':[[/CAYENNE\s?GTS|MACAN\s?GTS|CAYMAN\s?GT4/i,4],[/BOXSTER/i,3],[/CAYENNE/i,3],[/CAYMAN/i,3],[/MACAN/i,3]],
  'SUBARU':[[/\bSTI\b/i,2],[/\bWRX\b/i,2]],
  'TOYOTA':[[/\bGR\b/i,2],[/SUPRA/i,2],[/TUNDRA/i,3]],
  'VOLKSWAGEN':[[/\bR[\s-]?LINE\b/i,2],[/\bR\b/i,3],[/TOUAREG/i,3]]
};

function resolveCategory(make, model, year, fuel){
  if(fuel==='ev') return 4;
  if(fuel==='hybrid') return 3;
  const base = MAKE_CAT[make] || 0;
  const rules = MODEL_CAT[make];
  if(rules && model){
    for(const [re, cat] of rules){
      if(re.test(model)){
        if(cat==='mustang') return (parseInt(year,10)||0) >= 2015 ? 2 : 3;
        return cat;
      }
    }
  }
  return base;
}


// Model suggestions per make (Australian market, roughly 2000 onwards). Customers can still type a model that is not listed.
const MODELS = {
  'ABARTH':['124 Spider','500','500e','595','595 Competizione','695','695 Esseesse','Punto'],
  'ALFA ROMEO':['147','156','159','4C','Brera','Giulia','Giulia Quadrifoglio','Giulietta','GT','Junior','MiTo','Spider','Stelvio','Stelvio Quadrifoglio','Tonale'],
  'ALPINA':['B3','B4','B5','B7','B8','D3','D4','D5','XB7','XD3','XD4'],
  'ASTON MARTIN':['DB11','DB12','DB7','DB9','DBS','DBX','Rapide','Vanquish','Vantage','Virage'],
  'AUDI':['A1','A3','A3 Sportback','A4','A4 Allroad','A4 Avant','A5','A5 Sportback','A6','A6 Allroad','A6 Avant','A7','A8','e-tron','e-tron GT','Q2','Q3','Q3 Sportback','Q4 e-tron','Q5','Q5 Sportback','Q6 e-tron','Q7','Q8','Q8 e-tron','R8','RS e-tron GT','RS Q3','RS Q8','RS3','RS4','RS5','RS6','RS7','S1','S3','S3 Sportback','S4','S5','S6','S7','S8','SQ2','SQ5','SQ6 e-tron','SQ7','SQ8','SQ8 e-tron','TT','TT Roadster','TT RS','TTS'],
  'BENTLEY':['Arnage','Bentayga','Continental','Continental GT','Flying Spur','Mulsanne'],
  'BMW':['1 Series','1 Series Hatch','2 Series','2 Series Active Tourer','2 Series Gran Coupe','3 Series','3 Series Touring','4 Series','4 Series Gran Coupe','5 Series','5 Series Touring','6 Series','7 Series','8 Series','i3','i4','i4 M50','i5','i7','i8','iX','iX M60','iX1','iX3','M135i','M2','M235i','M3','M340i','M4','M440i','M5','M6','M8','X1','X1 M35i','X2','X2 M35i','X3','X3 M','X3 M40i','X4','X4 M','X5','X5 M','X5 M60i','X6','X6 M','X6 M60i','X7','X7 M60i','XM','Z3','Z4','Z4 M40i'],
  'BYD':['Atto 1','Atto 2','Atto 3','Dolphin','Seal','Sealion 5','Sealion 6','Sealion 7','Shark 6','Tang'],
  'CADILLAC':['Escalade','Lyriq','Optiq'],
  'CATERHAM':['Seven'],
  'CHERY':['J1','J11','J3','Jaecoo J7','Omoda 5','Omoda C5','Omoda E5','Tiggo 4 Pro','Tiggo 7 Pro','Tiggo 8 Pro','Tiggo 9'],
  'CHEVROLET':['Camaro','Corvette','Corvette Stingray','Corvette Z06','Silverado 1500','Silverado 1500 LTZ','Silverado 2500HD','Silverado 2500HD LTZ','Silverado 3500HD'],
  'CHRYSLER':['300','300 SRT','300C','Grand Voyager','PT Cruiser','Sebring','Voyager'],
  'CITROEN':['Berlingo','C3','C3 Aircross','C4','C4 Cactus','C4 Picasso','C4 X','C5','C5 Aircross','C5 X','Dispatch','DS3','DS4','DS5','Grand C4 Picasso','Jumpy','Xsara'],
  'DEEPAL':['E07','S05','S07'],
  'DODGE':['Avenger','Caliber','Challenger','Journey','Nitro','Viper'],
  'ELFIN':['Clubman','MS8','Streamliner','T5'],
  'FERRARI':['296','360','430','458','488','812','California','F8','FF','GTC4Lusso','Portofino','Purosangue','Roma','SF90'],
  'FIAT':['500','500e','500X','600','Abarth 595','Doblo','Ducato','Ducato Van','Freemont','Fullback','Panda','Punto','Scudo','Tipo'],
  'FORD':['Bronco','EcoSport','Endura','Escape','Everest','Everest Platinum','Everest Sport','Everest Trend','Explorer','F-150','F-150 Lariat','F-150 Platinum','Fairlane','Falcon','Falcon Ute','Falcon XR6','Falcon XR8','Fiesta','Fiesta ST','Focus','Focus RS','Focus ST','Kuga','Mondeo','Mondeo Wagon','Mustang','Mustang Mach-E','Puma','Ranger','Ranger PHEV','Ranger Platinum','Ranger Raptor','Ranger Sport','Ranger Wildtrak','Ranger XL','Ranger XLS','Ranger XLT','Territory','Territory Titanium','Transit','Transit Connect','Transit Custom'],
  'FOTON':['Aumark','Sauvana','Tunland','View'],
  'FPV':['F6','GT','GT-P','Pursuit','Super Pursuit','Territory F6X'],
  'FUSO':['Canter','eCanter','Fighter','Shogun'],
  'GEELY':['Coolray','EX5','Starray'],
  'GENESIS':['G70','G70 Shooting Brake','G80','G90','GV60','GV70','GV70 Electrified','GV80','GV80 Coupe'],
  'GMC':['Sierra 1500','Sierra 2500HD','Sierra 3500HD','Yukon','Yukon Denali'],
  'GREAT WALL':['Cannon','SA220','Steed','V200','V240','X200','X240'],
  'GWM':['Cannon','Cannon Alpha','Cannon XSR','Haval H6','Haval H6 GT','Haval H6 Hybrid','Haval Jolion','Jolion','Ora','Tank 300','Tank 300 Hybrid','Tank 500','Tank 500 Hybrid','Ute'],
  'HAVAL':['H2','H6','H6 GT','H6 Hybrid','H9','Jolion','Jolion Hybrid'],
  'HINO':['300 Series','500 Series','700 Series','Dutro'],
  'HOLDEN':['Acadia','Adventra','Astra','Barina','Calais','Calais V','Calibra','Caprice','Captiva','Colorado','Colorado 7','Commodore','Commodore SS','Commodore SV6','Commodore VE','Commodore VF','Commodore VT','Commodore VX','Commodore VY','Commodore VZ','Commodore ZB','Crewman','Cruze','Cruze Hatch','Epica','Equinox','Malibu','Monaro','Rodeo','Spark','Statesman','Trailblazer','Trax','Ute','Ute SS','Viva','Volt'],
  'HONDA':['Accord','Accord Euro','City','Civic','Civic Hatch','Civic Type R','CR-V','CR-V Hybrid','CR-Z','e:Ny1','HR-V','HR-V Hybrid','Insight','Integra','Jazz','Legend','MDX','NSX','Odyssey','Odyssey Absolute','S2000','ZR-V','ZR-V Hybrid'],
  'HSV':['Clubsport','Clubsport R8','Colorado SportsCat','Grange','GTS','GTS-R','Maloo','Maloo R8','Senator','Senator Signature','W1'],
  'HUMMER':['H2','H3'],
  'HYUNDAI':['Accent','Elantra','Elantra N','Getz','i20','i20 N','i30','i30 Fastback','i30 N','i30 N Line','i30 Sedan','i40','i45','iLoad','iMax','Inster','Ioniq','Ioniq 5','Ioniq 5 N','Ioniq 6','Kona','Kona Electric','Kona Hybrid','Kona N','Palisade','Santa Cruz','Santa Fe','Santa Fe Hybrid','Sonata','Staria','Tucson','Tucson Hybrid','Tucson N Line','Veloster','Venue'],
  'INEOS':['Grenadier','Grenadier Quartermaster','Grenadier Station Wagon'],
  'INFINITI':['FX','Q30','Q50','Q60','Q70','QX30','QX50','QX70','QX80'],
  'ISUZU':['D-Max','D-Max LS-U','D-Max SX','D-Max X-Terrain','FRR','FVR','MU-X','MU-X LS-T','NLR','NNR','NPR','NPS'],
  'JAGUAR':['E-Pace','F-Pace','F-Pace SVR','F-Type','I-Pace','S-Type','X-Type','XE','XE R-Dynamic','XF','XF Sportbrake','XJ','XK'],
  'JEEP':['Avenger','Cherokee','Commander','Compass','Gladiator','Grand Cherokee','Grand Cherokee 4xe','Grand Cherokee L','Grand Cherokee SRT','Grand Cherokee Trackhawk','Patriot','Renegade','Wrangler','Wrangler Rubicon','Wrangler Unlimited'],
  'KIA':['Carens','Carnival','Cerato','EV3','EV5','EV6','EV9','K4','Niro','Niro EV','Niro Hybrid','Optima','Picanto','Picanto GT','Rio','Rondo','Seltos','Sorento','Sorento Hybrid','Sorento PHEV','Soul','Sportage','Sportage Hybrid','Stinger','Stinger GT','Stonic','Tasman'],
  'KOENIGSEGG':['Agera','Jesko','Regera'],
  'LAMBORGHINI':['Aventador','Gallardo','Huracan','Revuelto','Urus'],
  'LAND ROVER':['Defender','Defender 110','Defender 130','Defender 90','Discovery','Discovery 3','Discovery 4','Discovery 5','Discovery Sport','Freelander','Range Rover','Range Rover Evoque','Range Rover Sport','Range Rover Sport SVR','Range Rover Velar','Range Rover Vogue'],
  'LDV':['D90','Deliver 9','eDeliver 9','eT60','G10','MIFA 9','T60','T60 Max','T60 Max Plus','Terron 9','V80'],
  'LEAPMOTOR':['B10','C10'],
  'LEXUS':['CT','ES','ES 300h','GS','GS F','GX','GX 550','IS','IS 300h','IS 350','IS 500','IS F','LBX','LC','LFA','LM','LS','LS 500h','LX','LX 600','NX','NX 350h','NX 450h+','RC','RC F','RX','RX 350','RX 450h','RX 500h','RZ','UX','UX 250h','UX 300e'],
  'LOTUS':['Eletre','Elise','Emira','Evora','Exige'],
  'MAHINDRA':['Pik-Up','Scorpio','XUV 3XO','XUV500','XUV700'],
  'MASERATI':['Ghibli','GranCabrio','GranTurismo','GranTurismo Folgore','Grecale','Grecale Folgore','Levante','Levante Trofeo','MC20','MC20 Cielo','Quattroporte'],
  'MAZDA':['121','BT-50','BT-50 Thunder','CX-3','CX-30','CX-5','CX-60','CX-60 PHEV','CX-7','CX-70','CX-8','CX-80','CX-9','CX-90','Mazda2','Mazda3','Mazda3 Hatch','Mazda3 Sedan','Mazda6','Mazda6 Wagon','MX-30','MX-5','MX-5 RF','RX-8','Tribute'],
  'MCLAREN':['540C','570GT','570S','600LT','620R','650S','675LT','720S','750S','765LT','Artura','GT','GTS','P1','Senna'],
  'MERCEDES-BENZ':['A 180','A 200','A 250','A 35 AMG','A 45 AMG','A-Class','A-Class Sedan','AMG A 35','AMG A 45 S','AMG C 43','AMG C 63 S','AMG CLA 35','AMG CLA 45 S','AMG E 53','AMG E 63 S','AMG G 63','AMG GLA 35','AMG GLA 45','AMG GLC 43','AMG GLC 63 S','AMG GLE 53','AMG GLE 63 S','AMG GT','AMG GT 4-Door','AMG SL 55','AMG SL 63','B 180','B 200','B-Class','C 180','C 200','C 250','C 300','C 43 AMG','C 63 AMG','C-Class','C-Class Coupe','C-Class Estate','CLA','CLA 180','CLA 200','CLA 250','CLA 45 AMG','CLA Shooting Brake','CLE','CLE Cabriolet','CLK','CLS','CLS 450','E 200','E 220d','E 250','E 300','E 350','E 53 AMG','E 63 AMG','E-Class','E-Class Coupe','E-Class Estate','EQA','EQA 250','EQB','EQB 250','EQC','EQE','EQE SUV','EQS','EQS SUV','EQV','G 400d','G 63 AMG','G-Class','GL','GLA','GLA 180','GLA 200','GLA 220d','GLA 250','GLB','GLB 180','GLB 200','GLB 250','GLC','GLC 200','GLC 220d','GLC 250','GLC 300','GLC 63 AMG','GLC Coupe','GLE','GLE 300d','GLE 350d','GLE 400d','GLE 450','GLE 63 AMG','GLE Coupe','GLK','GLS','GLS 450','Maybach','Maybach 57','Maybach 57 S','Maybach 62','Maybach 62 S','Maybach EQS 680 SUV','Maybach GLS 600','Maybach S 500','Maybach S 560','Maybach S 580','Maybach S 600','Maybach S 650','Maybach S 680','Maybach SL 680','ML','ML 250','ML 350','ML 63 AMG','R-Class','S 450','S 500','S 580','S-Class','SL','SL 350','SL 500','SLC','SLK','SLK 200','SLK 350','Sprinter','Sprinter Cab Chassis','Sprinter Van','V-Class','Valente','Viano','Vito','Vito Crew Cab','Vito Van','X-Class'],
  'MG':['3','4','5','Cyberster','HS','HS Hybrid+','HS Plus EV','MG3','MG4','MG4 XPOWER','MG5','QS','RX5','S5 EV','U9','ZS','ZS EV','ZS Hybrid+','ZST'],
  'MINI':['Aceman','Clubman','Convertible','Cooper','Cooper S','Cooper SE','Countryman','Countryman SE','Electric','Hatch','John Cooper Works','Paceman','Roadster'],
  'MITSUBISHI':['ASX','Challenger','Eclipse Cross','Express','Lancer','Lancer Evolution','Magna','Mirage','Outlander','Outlander PHEV','Outlander Sport','Pajero','Pajero Exceed','Pajero GLS','Pajero GLX','Pajero Sport','Triton','Triton GLR','Triton GLS','Triton GSR'],
  'MORGAN':['Plus Four','Plus Six','Roadster'],
  'NISSAN':['350Z','370Z','Ariya','Dualis','GT-R','Juke','Leaf','Maxima','Micra','Murano','Navara','Navara PRO-4X','Navara ST','Navara ST-X','Pathfinder','Patrol','Patrol Ti','Patrol Ti-L','Patrol Warrior','Pulsar','Qashqai','Skyline','Tiida','X-Trail','X-Trail e-POWER','Z','Z Nismo'],
  'OPEL':['Astra','Corsa','Insignia'],
  'PEUGEOT':['2008','208','3008','307','308','408','408 GT','5008','508','Boxer','E-2008','E-208','E-3008','Expert','Landtrek','Partner','Partner Van','RCZ'],
  'POLESTAR':['Polestar 2','Polestar 3','Polestar 4'],
  'PORSCHE':['718 Boxster','718 Cayman','911','911 Carrera','911 Carrera S','911 GT3','911 Targa','911 Turbo','911 Turbo S','Boxster','Cayenne','Cayenne Coupe','Cayenne E-Hybrid','Cayenne GTS','Cayenne Turbo','Cayman','Cayman GT4','Macan','Macan Electric','Macan GTS','Panamera','Panamera 4','Panamera E-Hybrid','Taycan','Taycan 4S','Taycan Cross Turismo','Taycan Turbo'],
  'PROTON':['Exora','Persona','Preve','Satria','Suprima S'],
  'RAM':['1500','1500 Express','1500 Laramie','1500 Rebel','1500 TRX','2500','2500 Laramie','3500','3500 Laramie'],
  'RENAULT':['Arkana','Austral','Captur','Clio','Kadjar','Kangoo','Koleos','Laguna','Master','Master Van','Megane','Megane E-Tech','Megane RS','Scenic','Trafic','Trafic Van'],
  'ROLLS-ROYCE':['Cullinan','Dawn','Ghost','Phantom','Spectre','Wraith'],
  'SAAB':['9-3','9-5'],
  'SKODA':['Elroq','Enyaq','Enyaq Coupe','Fabia','Kamiq','Karoq','Kodiaq','Kodiaq RS','Octavia','Octavia RS','Octavia Wagon','Rapid','Roomster','Scala','Superb','Superb Wagon','Yeti'],
  'SMART':['#1','#3','ForFour','ForTwo'],
  'SSANGYONG':['Actyon','Korando','Musso','Musso XLV','Rexton','Rexton Sports','Stavic','Tivoli','Torres','Torres EVX'],
  'SUBARU':['BRZ','BRZ tS','Crosstrek','Crosstrek Hybrid','Forester','Forester Hybrid','Impreza','Levorg','Liberty','Outback','Outback XT','Solterra','Tribeca','WRX','WRX Sportswagon','WRX STI','XV','XV Hybrid'],
  'SUZUKI':['Alto','APV','Baleno','Celerio','eVitara','Grand Vitara','Ignis','Jimny','Jimny XL','Kizashi','S-Cross','S-Cross Turbo','Swift','Swift Hybrid','Swift Sport','Vitara','Vitara Turbo'],
  'TATA':['Telcoline','Xenon'],
  'TESLA':['Cybertruck','Model 3','Model 3 Performance','Model S','Model X','Model Y','Model Y Performance'],
  'TOYOTA':['86','86 GTS','Aurion','Avalon','bZ4X','C-HR','C-HR Hybrid','Camry','Camry Hybrid','Celica','Corolla','Corolla Cross','Corolla Cross Hybrid','Corolla Hybrid','Corolla Sedan','Echo','FJ Cruiser','Fortuner','GR Corolla','GR Supra','GR Yaris','GR86','HiAce','HiAce Commuter','Hilux','Hilux GR Sport','Hilux Rogue','Hilux Rugged X','Hilux SR','Hilux SR5','Kluger','Kluger Hybrid','Land Cruiser','Land Cruiser 100','Land Cruiser 200','Land Cruiser 250','Land Cruiser 300','Land Cruiser 300 GR Sport','Land Cruiser 70','Land Cruiser 70 Series','Land Cruiser 76','Land Cruiser 78','Land Cruiser 79','Land Cruiser Prado','Land Cruiser Prado 120','Land Cruiser Prado 150','Prado','Prius','Prius C','Prius Prime','Prius V','RAV4','RAV4 Hybrid','Rukus','Supra','Tarago','Tundra','Tundra Limited','Yaris','Yaris Cross','Yaris Cross Hybrid','Yaris Hybrid'],
  'VOLKSWAGEN':['Amarok','Amarok Aventura','Amarok Highline','Amarok Style','Arteon','Beetle','Caddy','California','Crafter','Golf','Golf Alltrack','Golf GTI','Golf R','Golf Wagon','ID. Buzz','ID.3','ID.4','ID.5','ID.7','Jetta','Multivan','Passat','Passat Alltrack','Polo','Polo GTI','Scirocco','T-Cross','T-Roc','T-Roc R','Tiguan','Tiguan Allspace','Tiguan R-Line','Touareg','Touareg R','Transporter'],
  'VOLVO':['C30','C40','EC40','EX30','EX40','EX90','S40','S60','S60 Recharge','S80','S90','V40','V50','V60','V60 Cross Country','V70','V90','V90 Cross Country','XC40','XC60','XC60 Recharge','XC70','XC90','XC90 Recharge'],
  'XPENG':['G6','G9','X9'],
  'ZEEKR':['001','7X','X'],
  'ZX AUTO':['Grand Tiger']
};
const normModel = s => String(s||'').toLowerCase().replace(/[^a-z0-9#]+/g,' ').trim();
function modelListed(make, model){
  const list = MODELS[make]; const t = normModel(model);
  if(!list || !t) return true;
  const ct = t.replace(/ /g,'');
  return list.some(m => { const n = normModel(m); const cn = n.replace(/ /g,''); return t === n || t.startsWith(n + ' ') || ct === cn || (/\d/.test(cn) && ct.startsWith(cn)); });
}
function fillModelList(){
  const dl = document.getElementById('v-model-list'); if(!dl) return;
  const list = MODELS[document.getElementById('v-make').value] || [];
  dl.innerHTML = list.map(m => '<option value="' + m.replace(/"/g,'&quot;') + '"></option>').join('');
}
function checkModelListed(){
  const make = document.getElementById('v-make').value, model = (document.getElementById('v-model').value||'').trim();
  const ok = modelListed(make, model);
  state.modelListed = ok;
  const note = document.getElementById('v-model-note');
  if(note) note.style.display = (!ok && model.length >= 2) ? 'block' : 'none';
  if(!ok && model.length >= 2 && window.mdsTrack && state._unlistedSent !== make+'|'+model){ state._unlistedSent = make+'|'+model; window.mdsTrack('model_not_listed', { make, model }); }
  return ok;
}

// === STATE ===
let state = {
  make:'', model:'', year:'', odo:'', fuel:'ice', cat:1, awd:false, driveSet:false, driveManual:false,
  product:'absolute', level:1, eopt:1, tlevel:1, tcPlus:false, evplan:'A', duration:2, roadside:'none'
};
let stripe = null, elements = null, paymentElement = null;

// === INIT ===
(function(){
  const sel = document.getElementById('v-year');
  const cur = new Date().getFullYear();
  // Any year from now back to 1950. Endurance Option 1 has no age or kilometre limit, so older cars can be bought online.
  for(let y = cur; y >= 1950; y--){
    const o = document.createElement('option');
    o.value = y; o.text = y; sel.appendChild(o);
  }
})();

// === NAV ===
function toggleNav(){
  document.getElementById('mobileNav').classList.toggle('open');
}

// === COVERAGE TABS ===
function showCoverage(type){
  document.querySelectorAll('.coverage-tab').forEach(t=>t.classList.remove('active'));
  document.querySelectorAll('.coverage-panel').forEach(p=>p.classList.remove('active'));
  event.target.classList.add('active');
  document.getElementById('cov-'+type).classList.add('active');
}

// === FAQ ===
function toggleFAQ(btn){
  const item = btn.closest('.faq-item');
  item.classList.toggle('open');
}

// === VEHICLE MAKE ===
function onMakeChange(){ fillModelList(); recalcCategory(); checkModelListed(); }
function recalcCategory(){
  const make = document.getElementById('v-make').value;
  const model = (document.getElementById('v-model').value||'').trim();
  const year = document.getElementById('v-year').value;
  const fuelEl = document.getElementById('v-fuel');
  let fuel = fuelEl ? fuelEl.value : 'ice';
  // Makes sold in Australia only as electric or plug-in hybrid vehicles: set the fuel type for the customer.
  const evMake = EV_ONLY_MAKES[make];
  if(evMake && fuelEl){
    const want = evMake.test(model) ? 'hybrid' : 'ev';
    if(fuelEl.value==='ice' || (model.length>=2 && fuelEl.value!==want && !state.fuelManual)){ fuelEl.value = want; fuel = want; }
  }
  // A model that is always a hybrid (including mild hybrids) is priced as Category 3.
  const mh = MILD_HYBRID[make];
  if(fuelEl && fuel==='ice' && !state.fuelManual && model.length>=2 && ((mh && mh.test(model)) || HYBRID_WORD.test(model))){ fuelEl.value = 'hybrid'; fuel = 'hybrid'; }
  state.make = make; state.model = model; state.fuel = fuel;
  syncFuelButtons();
  syncDrive();
  const hev = document.getElementById('hev-note'); if(hev) hev.style.display = fuel==='ice' ? 'none' : 'block';
  const cat = resolveCategory(make, model, year, fuel);
  const el = document.getElementById('cat-display');
  const hint = document.getElementById('cat-hint');
  if(cat){
    state.cat = cat;
    el.textContent = 'Category '+cat;
    el.style.display = 'inline-flex';
    hint.style.display = 'block';
    hint.textContent = fuel==='ev' ? 'Electric vehicles are Category 4' : fuel==='hybrid' ? 'Hybrid vehicles are Category 3' : (cat!==MAKE_CAT[make] ? 'Based on make and model' : 'Based on make; some models are rated higher');
    if(state.product==='absolute' && document.getElementById('step-2').style.display!=='none') updateLevelAvail();
    if(state.product==='totalcover' && document.getElementById('step-2').style.display!=='none') updateTcAvail(false);
  } else {
    el.style.display = 'none'; hint.style.display='block'; hint.textContent = 'Select make above to auto-detect';
  }
}

// === DRIVE TYPE (4WD / AWD) ===
// AWD_ALWAYS: sold in Australia only as 4WD or AWD, so the surcharge is switched on automatically.
// AWD_MIXED: sold as both 2WD and 4WD/AWD, so the customer must choose.
// Anything else: the customer chooses. Customers can always override; a note asks them to check.
const AWD_ALWAYS = {
  'TOYOTA':[/LAND\s?CRUISER|PRADO|FJ\s?CRUISER|\bGR\s?YARIS|\bGR\s?COROLLA|SEQUOIA/i],
  'NISSAN':[/PATROL|GT-?R\b/i],
  'MITSUBISHI':[/^\s*PAJERO(\s+(GLX|GLS|EXCEED|VRX))?\s*$|EVOLUTION|\bEVO\b|OUTLANDER\s?PHEV/i],
  'FORD':[/RANGER\s?RAPTOR|\bRAPTOR\b|BRONCO|FOCUS\s?RS/i],
  'JEEP':[/WRANGLER|GLADIATOR|TRACKHAWK|GRAND\s?CHEROKEE\s?SRT/i],
  'LAND ROVER':[/DEFENDER|^\s*DISCOVERY\s*$|DISCOVERY\s+[0-9]|RANGE\s?ROVER\s*$|RANGE\s?ROVER\s+(SPORT|VELAR|VOGUE|AUTOBIOGRAPHY|HSE|SV)/i],
  'SUBARU':[/^(?!.*\bBRZ\b).+/i],
  'AUDI':[/\bQ7\b|\bSQ\s?\d|\bQ8\b|\bRS\s?\d|\bRS\s?Q|\bR8\b|ALLROAD|\bS\s?[1-8]\b|^\s*E-?TRON|E-?TRON\s?GT|TT\s?RS|\bTTS\b/i],
  'BMW':[/\bX6\b|\bX7\b|\bXM\b|X3\s?M|X4\s?M|X5\s?M|X6\s?M|\bIX\b(?!\s?[13])/i],
  'MERCEDES-BENZ':[/G[\s-]?CLASS|\bG\s?\d{2,3}\b|\bGLE\b|\bML\b|\bGLS\b|\b(A|CLA|GLA)\s?45\b|\bA\s?35\b|GLC\s?63|GLE\s?63|E\s?63|\bEQC\b/i],
  'PORSCHE':[/CAYENNE|MACAN(?!\s?ELECTRIC)/i],
  'LAMBORGHINI':[/URUS|AVENTADOR|REVUELTO/i],
  'BENTLEY':[/BENTAYGA|CONTINENTAL|FLYING\s?SPUR/i],
  'ROLLS-ROYCE':[/CULLINAN/i],
  'FERRARI':[/PUROSANGUE|\bFF\b|GTC4/i],
  'INEOS':[/.+/],
  'SUZUKI':[/JIMNY/i],
  'LEXUS':[/\bLX\b|\bGX\b/i],
  'HUMMER':[/.+/],
  'RAM':[/.+/],
  'CHEVROLET':[/SILVERADO/i],
  'GMC':[/.+/],
  'VOLKSWAGEN':[/TOUAREG|GOLF\s?R\b|T-?ROC\s?R\b|TIGUAN\s?R\b(?!-?\s?LINE)/i],
  'GWM':[/TANK/i],
  'TESLA':[/MODEL\s?X/i],
  'VOLVO':[/EX90/i],
  'BYD':[/SHARK|TANG/i],
  'ALPINA':[/XB7|XD3|XD4/i]
};
const AWD_MIXED = {
  'TOYOTA':[/HILUX|RAV\s?4|KLUGER|FORTUNER|C-?HR|COROLLA\s?CROSS|YARIS\s?CROSS|TUNDRA|BZ4X/i],
  'FORD':[/RANGER|EVEREST|TERRITORY|ESCAPE|KUGA|EXPLORER|F-?150|MACH-?E|ENDURA|TRANSIT/i],
  'NISSAN':[/NAVARA|X-?TRAIL|PATHFINDER|QASHQAI|MURANO|DUALIS|JUKE|ARIYA/i],
  'MITSUBISHI':[/TRITON|PAJERO\s?SPORT|PAJERO|OUTLANDER|ASX|ECLIPSE\s?CROSS|CHALLENGER/i],
  'ISUZU':[/D-?MAX|MU-?X|\bNPR\b|\bNLR\b|\bNNR\b/i],
  'MAZDA':[/BT-?50|CX-?\d+|TRIBUTE|MAZDA\s?3|\b3\b/i],
  'HOLDEN':[/COLORADO|RODEO|TRAILBLAZER|CAPTIVA|ACADIA|EQUINOX|ADVENTRA|COMMODORE|CREWMAN|CALAIS/i],
  'HYUNDAI':[/SANTA\s?FE|TUCSON|PALISADE|KONA|IONIQ\s?5|IONIQ\s?6|STARIA/i],
  'KIA':[/SORENTO|SPORTAGE|EV5|EV6|EV9|SELTOS|TASMAN|MOHAVE/i],
  'JEEP':[/CHEROKEE|COMPASS|RENEGADE|PATRIOT|COMMANDER/i],
  'LAND ROVER':[/DISCOVERY\s?SPORT|EVOQUE|FREELANDER/i],
  'AUDI':[/\bQ[2-6]\b|Q4|Q6|\bA[3-8]\b|\bTT\b/i],
  'BMW':[/\bX[1-5]\b|[1-8]\s?SERIES|\bM[2-8]\b|\bI[3-7]\b|\bIX[13]\b|\b\d{3}[ID]\b/i],
  'MERCEDES-BENZ':[/GLA|GLB|GLC|EQB|C-?CLASS|E-?CLASS|S-?CLASS|CLA|CLS|A-?CLASS|B-?CLASS|X-?CLASS|SPRINTER|VITO|VALENTE|EQA|EQE|EQS|\bC\s?\d{3}|\bE\s?\d{3}/i],
  'VOLKSWAGEN':[/AMAROK|TIGUAN|PASSAT|ARTEON|CRAFTER|TRANSPORTER|MULTIVAN|T-?ROC|ID\.?\s?[45]|CALIFORNIA|GOLF\s?ALLTRACK/i],
  'SKODA':[/KODIAQ|KAROQ|OCTAVIA|SUPERB|ENYAQ|YETI/i],
  'VOLVO':[/XC40|XC60|XC70|XC90|V60|V90|S60|S90|C40|EC40|EX30|EX40/i],
  'LEXUS':[/\bRX\b|\bNX\b|\bUX\b|\bLS\b|\bRZ\b|\bLBX\b/i],
  'PORSCHE':[/911|TAYCAN|PANAMERA|MACAN/i],
  'TESLA':[/MODEL\s?[3SY]/i],
  'HONDA':[/CR-?V|MDX/i],
  'LDV':[/T60|TERRON|D90|V80/i],
  'GWM':[/CANNON|\bUTE\b|HAVAL\s?H6|JOLION/i],
  'GREAT WALL':[/.+/],
  'HAVAL':[/.+/],
  'SSANGYONG':[/.+/],
  'MAHINDRA':[/.+/],
  'RENAULT':[/KOLEOS|AUSTRAL/i],
  'PEUGEOT':[/3008|LANDTREK/i],
  'CHERY':[/TIGGO|JAECOO/i],
  'MG':[/\bHS\b|\bMG4\b|\b4\b|CYBERSTER/i],
  'GENESIS':[/GV80|GV70|GV60|G70|G80|G90/i],
  'INFINITI':[/QX|Q50|Q70|FX/i],
  'MASERATI':[/LEVANTE|GRECALE|GHIBLI|QUATTROPORTE/i],
  'JAGUAR':[/F-?PACE|E-?PACE|I-?PACE|XF|XE|XJ|F-?TYPE/i],
  'ALFA ROMEO':[/STELVIO|GIULIA|TONALE/i],
  'LAMBORGHINI':[/HURACAN|GALLARDO/i],
  'ASTON MARTIN':[/DBX/i],
  'FIAT':[/500X|PANDA/i],
  'CITROEN':[/C5\s?AIRCROSS/i],
  'POLESTAR':[/.+/],
  'BYD':[/SEAL\b|SEALION/i],
  'ZEEKR':[/.+/],
  'XPENG':[/.+/],
  'LEAPMOTOR':[/C10/i],
  'DEEPAL':[/S07/i],
  'FOTON':[/TUNLAND/i],
  'FUSO':[/CANTER/i],
  'HINO':[/.+/],
  'SUBARU':[/BRZ/i]
};
function driveRule(make, model){
  const m = String(model||'').trim(); if(!make || m.length < 2) return '';
  const hit = (tbl) => (tbl[make]||[]).some(re => re.test(m));
  if(make==='SUBARU' && /\bBRZ\b/i.test(m)) return 'rwd';
  if(hit(AWD_ALWAYS)) return 'always';
  if(hit(AWD_MIXED)) return 'mixed';
  return '';
}
function paintDrive(){
  const b2=document.getElementById('drv-2'), b4=document.getElementById('drv-4'); if(!b2||!b4) return;
  b2.classList.toggle('selected', state.driveSet && !state.awd); b2.setAttribute('aria-checked', String(state.driveSet && !state.awd));
  b4.classList.toggle('selected', state.driveSet && state.awd); b4.setAttribute('aria-checked', String(state.driveSet && state.awd));
  if(document.getElementById('step-2') && document.getElementById('step-2').style.display!=='none') updatePrices();
}
function driveNote(text, cls){
  const n=document.getElementById('drive-note'); if(!n) return;
  n.className='drive-note'+(cls?' '+cls:''); n.textContent=text;
}
function setDrive(awd, auto){
  state.awd = !!awd; state.driveSet = true;
  if(!auto) state.driveManual = true;
  const e=document.querySelector('#drive-group .ferr'); if(e) e.remove(); const o=document.getElementById('drv-opts'); if(o) o.removeAttribute('aria-invalid');
  paintDrive();
  const rule = driveRule(state.make, state.model), name = (state.model||'this model');
  if(rule==='always' && !state.awd) driveNote('Our records show the '+name+' is sold in Australia as 4WD or AWD only. If yours is 2WD, you can continue. We check the drive type before your cover is lodged, and a wrong answer can delay it.', 'warn');
  else if(rule==='always') driveNote('The '+name+' is 4WD or AWD, so the $110 4WD/AWD surcharge is included in your price.', 'auto');
  else if(rule==='rwd' && state.awd) driveNote('Our records show the '+name+' is rear-wheel drive. Choose 2WD unless yours has been converted.', 'warn');
  else if(rule==='mixed') driveNote('The '+name+' is sold in both 2WD and 4WD/AWD versions. Thanks for confirming yours.', '');
  else driveNote(state.awd ? '4WD/AWD selected: a $110 surcharge applies.' : '2WD selected.', '');
}
function syncDrive(){
  const rule = driveRule(state.make, state.model), name = state.model;
  if(rule===state._driveRule && name===state._driveModel) return;
  state._driveRule = rule; state._driveModel = name;
  if(rule==='always'){ setDrive(true, true); state.driveManual = false; return; }
  if(rule==='rwd'){ setDrive(false, true); state.driveManual = false; driveNote('The '+name+' is rear-wheel drive, so no 4WD/AWD surcharge applies.', 'auto'); return; }
  // Model changed away from an auto-set answer: ask again rather than keep a guess.
  if(state.driveSet && !state.driveManual){ state.driveSet = false; state.awd = false; paintDrive(); }
  if(rule==='mixed' && !state.driveSet) driveNote('The '+name+' is sold in both 2WD and 4WD/AWD versions. Choose the one that matches your car. Check the badge or the rego papers if you are not sure.', '');
  else if(!state.driveSet) driveNote('Not sure? Check the badge on the back of the car or the rego papers.', '');
  else driveNote(state.awd ? '4WD/AWD selected: a $110 surcharge applies. Change it above if that is not right.' : '2WD selected.', '');
}
// Kept for older links and saved sessions.
function toggleAWD(){ setDrive(!state.awd); }

// === MODEL PICKER (replaces the browser datalist, which hid most models once text was entered) ===
let mmIdx = -1;
function mmItems(){
  const make = document.getElementById('v-make').value, list = MODELS[make] || [];
  const q = normModel(document.getElementById('v-model').value);
  // Full list when empty or when the box still holds the model just picked, so reopening shows every model.
  if(!q || q===normModel(window._mmPicked)) return {make, items:list, all:true};
  // Spaces are ignored, so "C250" finds "C 250" and "gle350" finds "GLE 350d".
  const cq = q.replace(/ /g,''), cm = m => normModel(m).replace(/ /g,'');
  const starts = list.filter(m => cm(m).startsWith(cq));
  const has = list.filter(m => !cm(m).startsWith(cq) && cm(m).includes(cq));
  return {make, items:starts.concat(has), all:false};
}
function mmRender(){
  const menu = document.getElementById('v-model-menu'); if(!menu) return;
  const {make, items, all} = mmItems(); mmIdx = -1;
  if(!make){ menu.innerHTML = '<div class="mm-empty">Choose the make first.</div>'; return; }
  const esc = t => String(t).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/"/g,'&quot;');
  menu.innerHTML = (all ? '<div class="mm-head">'+esc(make)+' models</div>' : '') +
    (items.length ? items.map((m,i)=>'<button type="button" class="mm-opt" role="option" id="mm-o'+i+'" data-v="'+esc(m)+'" onmousedown="event.preventDefault()" onclick="mmPick(this.dataset.v)">'+esc(m)+'</button>').join('')
                  : (()=>{ const t=(document.getElementById('v-model').value||'').trim().toLowerCase(); const mk=document.getElementById('v-make'); const isMake = t.length>=3 && mk && [...mk.options].some(o=>o.value && (o.value.toLowerCase()===t || o.text.toLowerCase()===t));
                      return isMake ? '<div class="mm-empty">That is the make. Type the model, for example Corolla, Ranger or A3.</div>' : '<div class="mm-empty">We do not have that model listed. You can keep going: we check it before your cover is lodged.</div>'; })());
}
function mmOpen(ev){ mmRender(); if(ev && ev.type==='focus' && innerWidth<700){ const i=document.getElementById('v-model'); const y=i.getBoundingClientRect().top; if(y>120) window.scrollBy({top:y-90, behavior:'smooth'}); } const m=document.getElementById('v-model-menu'); m.classList.add('open'); document.getElementById('v-model').setAttribute('aria-expanded','true'); }
function mmClose(){ const m=document.getElementById('v-model-menu'); if(m) m.classList.remove('open'); const i=document.getElementById('v-model'); if(i) i.setAttribute('aria-expanded','false'); }
function mmFilter(){ mmOpen(); }
function mmBlur(){ setTimeout(()=>{ mmClose(); checkModelListed(); }, 120); }
function mmPick(v){
  const inp = document.getElementById('v-model'); inp.value = v; window._mmPicked = v; mmClose();
  const e=inp.parentElement.parentElement.querySelector('.ferr'); if(e) e.remove(); inp.removeAttribute('aria-invalid');
  recalcCategory(); checkModelListed();
}
function mmKey(ev){
  const menu = document.getElementById('v-model-menu'); const opts = menu ? [...menu.querySelectorAll('.mm-opt')] : [];
  if(ev.key==='ArrowDown'||ev.key==='ArrowUp'){
    if(!menu.classList.contains('open')) mmOpen();
    if(!opts.length) return; ev.preventDefault();
    mmIdx = ev.key==='ArrowDown' ? Math.min(opts.length-1, mmIdx+1) : Math.max(0, mmIdx-1);
    opts.forEach((o,i)=>o.classList.toggle('act', i===mmIdx)); opts[mmIdx].scrollIntoView({block:'nearest'});
    document.getElementById('v-model').setAttribute('aria-activedescendant', opts[mmIdx].id);
  } else if(ev.key==='Enter' && menu.classList.contains('open') && mmIdx>=0 && opts[mmIdx]){ ev.preventDefault(); mmPick(opts[mmIdx].dataset.v); }
  else if(ev.key==='Escape'){ mmClose(); }
}

// === PRODUCT SELECT ===
function selectProduct(p){
  // Paid add-ons stay off unless chosen: coming back from roadside-only clears the roadside plan.
  if(state.product==='roadside' && p!=='roadside') state.roadside='none';
  state.product = p;
  document.getElementById('ps-absolute').classList.toggle('selected', p==='absolute');
  document.getElementById('ps-endurance').classList.toggle('selected', p==='endurance');
  document.getElementById('ps-roadside').classList.toggle('selected', p==='roadside');
  document.getElementById('ps-totalcover').classList.toggle('selected', p==='totalcover');
  document.getElementById('ps-ev').classList.toggle('selected', p==='ev');
  const dg = document.getElementById('drive-group'); if(dg) dg.style.display = p==='roadside' ? 'none' : '';
  if(p!=='roadside' && !state.driveSet && typeof curStep!=='undefined' && curStep>1 && typeof goStep==='function') setTimeout(()=>{ goStep(1); const g=document.getElementById('drive-group'); g && g.scrollIntoView({behavior:'smooth',block:'center'}); }, 0);
  document.getElementById('totalcover-duration').style.display = p==='totalcover'?'block':'none';
  document.getElementById('tc-none-note').style.display = 'none';
  document.getElementById('ev-duration').style.display = p==='ev'?'block':'none';
  document.getElementById('absolute-duration').style.display = p==='absolute'?'block':'none';
  document.getElementById('endurance-duration').style.display = p==='endurance'?'block':'none';
  document.getElementById('endurance-enquiry').style.display = 'none';
  document.getElementById('roadside-only-note').style.display = p==='roadside'?'block':'none';
  const atn = document.getElementById('abs-tc-note'); if(atn) atn.style.display = (p==='absolute'||p==='totalcover') ? 'block' : 'none';
  document.getElementById('no-level-note').style.display = p==='absolute' ? document.getElementById('no-level-note').style.display : 'none';
  document.getElementById('next2').style.display = 'inline-flex';
  document.getElementById('next2').textContent = p==='roadside' ? 'Next: Choose Plan →' : 'Next: Roadside →';
  if(p==='roadside'){ if(state.roadside==='none') selectRoadside('star3'); }
  if(p==='absolute') updateLevelAvail();
  if(p==='endurance'){ if(![1,3,5].includes(state.duration)) selectDuration(3); updateEndAvail(true); }
  if(p==='ev'){ if(![1,3,5].includes(state.duration)) selectDuration(3); updateEvAvail(true); }
  if(p==='totalcover') updateTcAvail(true);
  applyRoadsideOnlyUI();
  updatePrices();
}

function applyRoadsideOnlyUI(){
  const ro = state.product==='roadside';
  const h = document.querySelector('#step-3 h2'); if(h) h.textContent = ro ? 'Choose your roadside plan' : 'Add Roadside Assistance?';
  const noneCard = document.getElementById('rs-none'); if(noneCard) noneCard.style.display = ro ? 'none' : '';
  const rsHelp = document.getElementById('rs-help'); if(rsHelp) rsHelp.style.display = ro ? 'block' : 'none';
  const durRow = document.getElementById('rs-duration'); if(durRow) durRow.style.display = ro ? 'block' : 'none';
  if(ro){ for(let i=1;i<=5;i++){ const rd=document.getElementById('rd'+i); if(rd) rd.classList.toggle('selected', i===state.duration); } }
  if(ro && state.roadside==='none') selectRoadside('star3');
  const termsLbl = document.querySelector('label[for="pay-accept"]');
  if(termsLbl) termsLbl.innerHTML = state.product==='totalcover'
    ? 'I have read the <a href="/docs/integrity-total-cover-warranty-pds-v1.2.pdf" target="_blank" rel="noopener" style="color:var(--accent);font-weight:700">Integrity Total Cover Motor Vehicle Warranty Financial Services Guide and PDS</a> (including the vehicle condition report requirement, the servicing requirements and the need to obtain Integrity\'s authorisation before any repair) and I agree to them. I confirm the vehicle details I entered are accurate. *'
    : state.product==='ev'
    ? 'I have read the <a href="/docs/integrity-ev-warranty-pds-v1.1.pdf" target="_blank" rel="noopener" style="color:var(--accent);font-weight:700">Integrity EV Motor Vehicle Warranty Financial Services Guide and PDS</a> (including the listed components, claim limits, servicing requirements and the need to obtain Integrity\'s authorisation before any repair) and I agree to them. I confirm the vehicle details I entered are accurate. *'
    : state.product==='endurance'
    ? 'I have read the ' + (window.END_TERMS_OK ? '<a href="/docs/integrity-endurance-warranty-pds-v2.2.pdf" target="_blank" rel="noopener" style="color:var(--accent);font-weight:700">Integrity Endurance Motor Vehicle Warranty Financial Services Guide and PDS</a>' : '<strong>Integrity Endurance Motor Vehicle Warranty Financial Services Guide and PDS</strong> (emailed with your certificate, or call 0485 007 300 for a copy now)') + ' (including the 20 covered components, claim limits, servicing requirements and the need to obtain Integrity\'s authorisation before any repair) and I agree to them. I confirm the vehicle details I entered are accurate. *'
    : ro
    ? 'I have read the roadside assistance key terms shown above for the plan I am buying, including that membership fees are non-refundable, and I agree to them. I confirm the details I entered are accurate. *'
    : 'I have read the <a href="/docs/integrity-absolute-warranty-pds-v3.5.pdf" target="_blank" rel="noopener" style="color:var(--accent);font-weight:700">Integrity Absolute Motor Vehicle Warranty Financial Services Guide and PDS</a> (including the servicing requirements and the need to obtain Integrity\'s authorisation before any repair) and I agree to them. I confirm the vehicle details I entered are accurate. *';
  const vpn = document.getElementById('vcr-pay-note'); if(vpn) vpn.style.display = ro ? 'none' : '';
  const payIntro = document.getElementById('step4-intro');
  if(payIntro) payIntro.textContent = 'Secure payment processed by Stripe. Pay by card, Google Pay, Apple Pay, or split your payment into interest-free instalments with Klarna (subject to eligibility). Once we have checked your details, your cover is lodged and your certificate is emailed to you.';
}

function roadsideProductLabel(){
  return (state.roadside==='star5'?'5':'3')+' Star Roadside Assistance '+state.duration+'yr (standalone)';
}

// === COVER LEVEL ===
function levelAvailable(n){
  const priced = ABSOLUTE[state.cat][n] !== null;
  if(!state.year || !state.odo) return priced;
  return priced && fitsLimit(LEVEL_QUAL[n], vehAgeKm());
}

function updateLevelAvail(pickBest){
  let firstOk = 0;
  for(let n=1;n<=4;n++){
    const ok = levelAvailable(n);
    document.getElementById('lv'+n).classList.toggle('disabled', !ok);
    if(ok && !firstOk) firstOk = n;
  }
  document.getElementById('lv-poa-note').style.display =
    (state.cat===4 && !levelAvailable(4) && ABSOLUTE[4][4]===null) ? 'block' : 'none';
  const none = firstOk === 0;
  document.getElementById('no-level-note').style.display = none ? 'block' : 'none';
  const durEl = document.getElementById('absolute-duration');
  const durBits = durEl.querySelectorAll('#dur-label,.duration-grid,.price-summary');
  if(none){
    durBits.forEach(e=>e.style.display='none');
    if(state.product==='absolute') document.getElementById('next2').style.display='none';
  } else {
    durBits.forEach(e=>e.style.display='');
    if(state.product==='absolute') document.getElementById('next2').style.display='inline-flex';
    let lastOk = 0; for(let n=1;n<=4;n++){ if(levelAvailable(n)) lastOk = n; }
    if(pickBest || !levelAvailable(state.level)) selectLevel(lastOk || firstOk); else selectLevel(state.level);
  }
}

function selectLevel(n){
  if(!levelAvailable(n)) return;
  state.level = n;
  for(let i=1;i<=4;i++) document.getElementById('lv'+i).classList.toggle('selected', i===n);
  updatePrices();
}

// === ENDURANCE OPTIONS ===
function endOptionAvailable(n){
  if(n===1) return true;
  if(!state.year || !state.odo) return true;
  return fitsLimit(END_QUAL[n], vehAgeKm());
}
function updateEndAvail(pickBest){
  let best = 1;
  for(let n=1;n<=4;n++){
    const ok = endOptionAvailable(n);
    document.getElementById('eo'+n).classList.toggle('disabled', !ok);
    if(ok) best = n;
  }
  if(pickBest || !endOptionAvailable(state.eopt)) selectEndOption(best); else selectEndOption(state.eopt);
}
function selectEndOption(n){
  if(!endOptionAvailable(n)) return;
  state.eopt = n;
  for(let i=1;i<=4;i++) document.getElementById('eo'+i).classList.toggle('selected', i===n);
  updatePrices();
}

// One label for every product, used for Stripe, tracking and the callback form
function productLabel(){
  if(state.product==='roadside') return roadsideProductLabel();
  if(state.product==='endurance') return 'Endurance Warranty Option '+state.eopt+' '+state.duration+'yr';
  if(state.product==='totalcover') return 'Total Cover '+(state.tcPlus?'Plus':'Standard')+' Cat '+state.cat+' Level '+state.tlevel+' '+state.duration+'yr';
  if(state.product==='ev') return 'EV Warranty '+(state.fuel==='ev'?'Electric':'Hybrid')+' Plan '+state.evplan+' '+state.duration+'yr';
  return 'Absolute Warranty Cat '+state.cat+' Level '+state.level;
}

// === PRICING TABS (public pricing section) ===
function showPricing(n){
  document.querySelectorAll('.pricing-tab').forEach((t,i)=>t.classList.toggle('active', i===n-1));
  for(let i=1;i<=4;i++) document.getElementById('pricecat-'+i).classList.toggle('active', i===n);
}

// === DURATION ===
function selectDuration(n){
  if((state.product==='endurance' || state.product==='ev') && ![1,3,5].includes(n)) return;
  state.duration = n;
  for(let i=1;i<=5;i++){
    document.getElementById('d'+i).classList.toggle('selected',i===n);
    const rd=document.getElementById('rd'+i); if(rd) rd.classList.toggle('selected',i===n);
    const ed=document.getElementById('ed'+i); if(ed) ed.classList.toggle('selected',i===n);
    const td=document.getElementById('td'+i); if(td) td.classList.toggle('selected',i===n);
    const vd=document.getElementById('vd'+i); if(vd) vd.classList.toggle('selected',i===n);
  }
  updatePrices();
}

// === ROADSIDE ===
function syncRoadsideTerms(){
  const box = document.getElementById('rs-terms'); if(box) box.style.display = state.roadside==='none' ? 'none' : 'block';
  const lbl = document.querySelector('label[for="pay-accept"]'); if(!lbl || state.product==='roadside') return;
  const extra = lbl.querySelector('.rs-extra');
  if(state.roadside==='none'){ if(extra) extra.remove(); return; }
  if(!extra){ const html = '<span class="rs-extra"> I have also read the roadside assistance key terms shown above, including that membership fees are non-refundable.</span>'; lbl.innerHTML = /\s\*\s*$/.test(lbl.innerHTML) ? lbl.innerHTML.replace(/\s\*\s*$/, html + ' *') : lbl.innerHTML + html; }
}
function selectRoadside(r){
  state.roadside = r;
  ['none','star3','star5'].forEach(x=>document.getElementById('rs-'+x).classList.toggle('selected',x===r));
  updatePrices();
}

// === PRICE CALC ===
function calcTotal(){
  const rs = state.roadside==='star3' ? ROADSIDE.star3[state.duration-1]
           : state.roadside==='star5' ? ROADSIDE.star5[state.duration-1] : 0;
  if(state.product==='roadside') return {base:0, awd:0, rs, total: rs};
  if(state.product==='totalcover'){
    const row = tcTable()[state.cat] && tcTable()[state.cat][state.tlevel];
    const base = (row && tcAvailable(state.tlevel)) ? row[state.duration-1] : 0;
    const awd = state.awd ? AWD_SURCHARGE : 0;
    return {base, awd, rs, total: base+awd+rs};
  }
  if(state.product==='ev'){
    const kind = state.fuel==='ev' ? 'electric' : 'hybrid';
    const base = (EVP[kind][state.evplan]||[])[EV_IDX[state.duration]] || 0;
    const awd = state.awd ? AWD_SURCHARGE : 0;
    return {base, awd, rs, total: base+awd+rs};
  }
  if(state.product==='endurance'){
    const base = (ENDURANCE[state.eopt]||{})[state.duration] || 0;
    const awd = state.awd ? AWD_SURCHARGE : 0;
    return {base, awd, rs, total: base+awd+rs};
  }
  const prices = ABSOLUTE[state.cat][state.level];
  const base = prices ? prices[state.duration-1] : 0;
  const awd = state.awd ? AWD_SURCHARGE : 0;
  return {base, awd, rs, total: base+awd+rs};
}

function fmt(n){ return '$'+n.toLocaleString('en-AU'); }

// Klarna Pay in 4 message under each price summary, for totals up to A$2,000 (Klarna's Pay in 4 limit).
const KLARNA_MAX = 2000;
function klarnaMsgHtml(total){
  if(!(total > 0 && total <= KLARNA_MAX)) return '';
  const part = (Math.round(total * 100) / 4 / 100).toLocaleString('en-AU', { minimumFractionDigits:2, maximumFractionDigits:2 });
  return '<span class="bnpl-badge">Klarna</span> <span>Or 4 interest-free payments of <b>$' + part + '</b>, every 2 weeks. Choose Klarna at checkout. Subject to Klarna approval; fees may apply. <a href="https://www.klarna.com/au/payments/pay-in-4/" target="_blank" rel="noopener">How it works</a></span>';
}
function updateBnplMsg(){
  let total = 0; try{ total = calcTotal().total; }catch(e){}
  const html = klarnaMsgHtml(total);
  document.querySelectorAll('.price-summary').forEach(box=>{
    // Not on the pay screen: there the customer picks Card or Klarna first, and the Klarna details show once it is chosen.
    if(box.closest('#step-4')){ const old = box.querySelector('.bnpl-msg'); if(old) old.remove(); return; }
    let m = box.querySelector('.bnpl-msg');
    if(!m){ m = document.createElement('p'); m.className = 'bnpl-msg'; box.appendChild(m); }
    m.innerHTML = html; m.style.display = html ? '' : 'none';
  });
}
// === BY APPLICATION, AND "SLIGHTLY OVER THE PUBLISHED LIMIT" ===
const APPLY_SETS = {
  absolute:   { box:'absolute-duration',   name:'Absolute Warranty',    keys:[1,2,3,4],     q:LEVEL_QUAL, ok:n=>levelAvailable(n),     lab:n=>'Level '+n,  lim:n=>['','up to $2,000 per claim','up to $5,000 per claim','up to $8,000 per claim','up to the market value of the car per claim'][n], cur:()=>state.level },
  totalcover: { box:'totalcover-duration', name:'Total Cover Warranty', keys:[1,2,3],       q:TC_QUAL,    ok:n=>tcAvailable(n),        lab:n=>'Level '+n,  lim:n=>['','up to $5,000 per claim','up to $8,000 per claim','up to the market value of the car per claim'][n], cur:()=>state.tlevel },
  ev:         { box:'ev-duration',         name:'EV Warranty',          keys:['A','C','D'], q:EV_QUAL,    ok:n=>evAvailable(n),        lab:n=>'Plan '+n,   lim:n=>EV_LIMIT[n].join(' / ')+' per claim', cur:()=>state.evplan },
  endurance:  { box:'endurance-duration',  name:'Endurance Warranty',   keys:[1,2,3,4],     q:END_QUAL,   ok:n=>endOptionAvailable(n), lab:n=>'Option '+n, lim:n=>END_LIMIT[n].join(' / ')+' per claim', cur:()=>state.eopt }
};
function applyList(p){
  const ak = vehAgeKm(), set = APPLY_SETS[p]; if(!ak || !set) return [];
  const row = k => ({ p, k, name:set.name, lab:set.lab(k), lim:set.lim(k) });
  const l = set.keys.filter(k => !fitsLimit(set.q[k], ak)).map(row);
  // An older car sees only Endurance (or EV): offer an application for the bigger warranty too.
  if(p==='endurance' && !isHev() && !APPLY_SETS.absolute.keys.some(levelAvailable)) l.unshift({ p:'absolute', k:1, name:'Absolute Warranty', lab:'Level 1', lim:APPLY_SETS.absolute.lim(1) });
  return l;
}
function renderApply(){
  const set = APPLY_SETS[state.product]; if(!set) return;
  const host = document.getElementById(set.box); if(!host) return;
  let over = host.querySelector('.lim-over'), app = host.querySelector('.lim-apply');
  const sum = host.querySelector('.price-summary');
  if(!over){ over = document.createElement('p'); over.className = 'lim-over'; host.insertBefore(over, sum); }
  if(!app){ app = document.createElement('div'); app.className = 'lim-apply'; host.appendChild(app); }
  const ak = vehAgeKm(), k = set.cur(), q = set.q[k];
  const isOver = !!(ak && q && set.ok(k) && overPublished(q, ak));
  over.style.display = isOver ? '' : 'none';
  if(isOver) over.textContent = 'Your car is just over the published limit for ' + set.lab(k) + ' (' + q[0] + ' years, ' + q[1].toLocaleString('en-AU') + ' km). Integrity\u2019s system accepts cars slightly over it. We check yours before lodging, and if Integrity does not accept it we refund you in full.';
  const l = applyList(state.product);
  app.style.display = l.length ? '' : 'none';
  app.innerHTML = l.length ? '<b class="lim-h">Want a higher claim limit?</b><p>Your car is outside the limits for these, so Integrity looks at each one and decides. It costs nothing to ask.</p>' +
    l.map((x,i) => '<button type="button" class="lim-btn" data-i="' + i + '"><span><strong>' + (x.p!==state.product ? x.name + ' ' : '') + x.lab + '</strong><small>' + x.lim + '</small></span><em>Apply</em></button>').join('') : '';
  app.onclick = e => { const b = e.target.closest('.lim-btn'); if(b) startApply(l[+b.dataset.i]); };
}
let applyFor = null;
function startApply(x){
  applyFor = x;
  window.mdsTrack && window.mdsTrack('apply_click', { product:x.name + ' ' + x.lab });
  showCallback('apply');
}
function updatePrices(){ updatePricesCore(); try{ renderApply(); }catch(e){} updateBnplMsg(); try{ document.body.classList.toggle('rs-only', state.product === 'roadside'); }catch(e){} }
function updatePricesCore(){
  if(state.product === 'roadside'){
    const {rs} = calcTotal();
    const dur = state.duration===1?'1 Year':state.duration+' Years';
    const rsLabel = state.roadside==='star5'?'5 Star Roadside':'3 Star Roadside';
    ['ps2-lines','ps3-lines','ps4-lines'].forEach(id=>{
      const el=document.getElementById(id); if(!el) return;
      el.innerHTML = `
      <div class="price-line"><span>Vehicle</span><span>${[state.make,state.model,state.year].filter(Boolean).join(' ')}${state.odo?' · '+Number(state.odo).toLocaleString()+' km':''}</span></div>
      <div class="price-line"><span>${rsLabel} Assistance (${dur})</span><span>${fmt(rs)}</span></div>
      <div class="price-line"><span>${state.roadside==='star5' ? 'Unlimited call-outs · towing 50/100 km · lockout' : '4 call-outs a year · towing 20/50 km'}</span><span>Included</span></div>
      <div class="price-line total"><span>Total (incl. GST)</span><span class="amount">${fmt(rs)}</span></div>`;
    });
    document.getElementById('rs3-price').textContent = (state.product==='roadside'?'':'+')+fmt(ROADSIDE.star3[state.duration-1])+' for '+state.duration+(state.duration>1?' years':' year');
    document.getElementById('rs5-price').textContent = (state.product==='roadside'?'':'+')+fmt(ROADSIDE.star5[state.duration-1])+' for '+state.duration+(state.duration>1?' years':' year');
    return;
  }
  if(state.product === 'endurance'){
    const {base,awd,rs,total} = calcTotal();
    const dur = state.duration===1?'1 Year':state.duration+' Years';
    const rsLabel = state.roadside==='star3'?'3 Star Roadside':state.roadside==='star5'?'5 Star Roadside':null;
    ['ps2e-lines','ps3-lines','ps4-lines'].forEach(id=>{
      const el=document.getElementById(id); if(!el) return;
      el.innerHTML = `
      <div class="price-line"><span>Vehicle</span><span>${[state.make,state.model,state.year].filter(Boolean).join(' ')}${state.odo?' · '+Number(state.odo).toLocaleString()+' km':''}</span></div>
      <div class="price-line"><span>Endurance Warranty (Option ${state.eopt}, ${dur})</span><span>${fmt(base)}</span></div>
      <div class="price-line"><span>Claim limits</span><span>${END_LIMIT[state.eopt][0]} engine/gearbox/diff/turbo · ${END_LIMIT[state.eopt][1]} other</span></div>
      ${awd?`<div class="price-line"><span>4WD/AWD surcharge</span><span>${fmt(awd)}</span></div>`:''}
      ${rs?`<div class="price-line"><span>${rsLabel} (${dur})</span><span>${fmt(rs)}</span></div>`:''}
      <div class="price-line total"><span>Total (incl. GST)</span><span class="amount">${fmt(total)}</span></div>`;
    });
    document.getElementById('rs3-price').textContent = (state.product==='roadside'?'':'+')+fmt(ROADSIDE.star3[state.duration-1])+' for '+state.duration+(state.duration>1?' years':' year');
    document.getElementById('rs5-price').textContent = (state.product==='roadside'?'':'+')+fmt(ROADSIDE.star5[state.duration-1])+' for '+state.duration+(state.duration>1?' years':' year');
    return;
  }
  if(state.product === 'totalcover' || state.product === 'ev'){
    const {base,awd,rs,total} = calcTotal();
    const dur = state.duration===1?'1 Year':state.duration+' Years';
    const rsLabel = state.roadside==='star3'?'3 Star Roadside':state.roadside==='star5'?'5 Star Roadside':null;
    const tc = state.product==='totalcover';
    const name = tc ? `Total Cover ${state.tcPlus?'Plus':'Standard'} (Cat ${state.cat}, Level ${state.tlevel}, ${dur})` : `EV Warranty (${state.fuel==='ev'?'Electric':'Hybrid'}, Plan ${state.evplan}, ${dur})`;
    const lim = tc ? `${TC_LIMIT[state.tlevel]} per claim${state.tcPlus?' · battery up to $5,000 per 12 months':''}` : `${EV_LIMIT[state.evplan][0]} major · ${EV_LIMIT[state.evplan][1]} other`;
    [tc?'ps2t-lines':'ps2v-lines','ps3-lines','ps4-lines'].forEach(id=>{
      const el=document.getElementById(id); if(!el) return;
      el.innerHTML = `
      <div class="price-line"><span>Vehicle</span><span>${[state.make,state.model,state.year].filter(Boolean).join(' ')}${state.odo?' · '+Number(state.odo).toLocaleString()+' km':''}</span></div>
      <div class="price-line"><span>${name}</span><span>${base?fmt(base):'POA'}</span></div>
      <div class="price-line"><span>Claim limit</span><span>${lim}</span></div>
      ${awd?`<div class="price-line"><span>4WD/AWD surcharge</span><span>${fmt(awd)}</span></div>`:''}
      ${rs?`<div class="price-line"><span>${rsLabel} (${dur})</span><span>${fmt(rs)}</span></div>`:''}
      <div class="price-line total"><span>Total (incl. GST)</span><span class="amount">${fmt(total)}</span></div>`;
    });
    document.getElementById('rs3-price').textContent = (state.product==='roadside'?'':'+')+fmt(ROADSIDE.star3[state.duration-1])+' for '+state.duration+(state.duration>1?' years':' year');
    document.getElementById('rs5-price').textContent = (state.product==='roadside'?'':'+')+fmt(ROADSIDE.star5[state.duration-1])+' for '+state.duration+(state.duration>1?' years':' year');
    return;
  }
  if(state.product !== 'absolute') return;
  const {base,awd,rs,total} = calcTotal();
  const dur = state.duration===1?'1 Year':state.duration+' Years';
  const rsLabel = state.roadside==='star3'?'3 Star Roadside':state.roadside==='star5'?'5 Star Roadside':null;

  const lines = (id) => {
    const el = document.getElementById(id); if(!el) return;
    el.innerHTML = `
      <div class="price-line"><span>Vehicle</span><span>${[state.make,state.model,state.year].filter(Boolean).join(' ')}${state.odo?' · '+Number(state.odo).toLocaleString()+' km':''}</span></div>
      <div class="price-line"><span>Absolute Warranty (Cat ${state.cat}, Level ${state.level}, ${dur})</span><span>${fmt(base)}</span></div>
      <div class="price-line"><span>Claim limit</span><span>${CLAIM_LIMIT[state.level]} per claim</span></div>
      ${awd?`<div class="price-line"><span>4WD/AWD surcharge</span><span>${fmt(awd)}</span></div>`:''}
      ${rs?`<div class="price-line"><span>${rsLabel} (${dur})</span><span>${fmt(rs)}</span></div>`:''}
      <div class="price-line total"><span>Total (incl. GST)</span><span class="amount">${fmt(total)}</span></div>`;
  };
  lines('ps2-lines'); lines('ps3-lines'); lines('ps4-lines');

  // Roadside price previews
  document.getElementById('rs3-price').textContent = (state.product==='roadside'?'':'+')+fmt(ROADSIDE.star3[state.duration-1])+' for '+state.duration+(state.duration>1?' years':' year');
  document.getElementById('rs5-price').textContent = (state.product==='roadside'?'':'+')+fmt(ROADSIDE.star5[state.duration-1])+' for '+state.duration+(state.duration>1?' years':' year');
}

// === WIZARD NAVIGATION ===
let curStep = 1;
// True once the vehicle questions have answers (a pay link fills them in, so it goes straight to payment).
function vehicleEntered(){ const v = id => (document.getElementById(id)||{}).value || ''; return !!(v('v-make') && v('v-model').trim() && v('v-year') && v('v-odo') !== ''); }
function goStep(n){
  // Roadside only (08/12/2026): the plan and price come first, then the vehicle, then details and payment (3, 1, 4).
  if(state.product==='roadside'){
    if(n===2) n = (curStep===1) ? 4 : 3;
    else if(n===4 && curStep===3 && !vehicleEntered()) n = 1;
    else if(n===3 && curStep===4) n = 1;
  }
  // Validate step 1 (not needed to see the roadside plans)
  if(n>1 && !(state.product==='roadside' && n===3) && !validateStep1()) return;
  // Refresh level eligibility from vehicle details
  if(n===2){ const fwd = n > curStep; syncHevProducts(); updateLevelAvail(fwd); updateEndAvail(fwd); updateTcAvail(fwd); updateEvAvail(fwd); refreshProductChoice(); if(state.product==='absolute'||state.product==='endurance'||state.product==='totalcover'||state.product==='ev') selectProduct(state.product); }
  // Init Stripe when hitting step 4
  if(n===3) applyRoadsideOnlyUI();
  if(n===4 && state.product==='roadside' && state.roadside==='none') selectRoadside('star3');
  if(n===4){ syncWarrantyOnly(); syncVcrNotice(); }
  if(n===4){ applyRoadsideOnlyUI(); syncRoadsideTerms(); }
  if(n===4){ try{ initStripe(); }catch(e){ ensurePayForm(); } }
  if(n===4) setPayLabel();
  if(n===4 && window.mdsTrack) window.mdsTrack('begin_checkout', { value: calcTotal().total, currency:'AUD', product: productLabel() });

  for(let i=1;i<=4;i++){
    const el = document.getElementById('step-'+i);
    if(el) el.style.display = i===n?'block':'none';
    const dot = document.getElementById('dot-'+i);
    dot.classList.toggle('active', i===n);
    dot.classList.toggle('done', i<n);
  }
  curStep = n;
  updatePrices(); // also at payment: on the roadside-only path the vehicle is entered after the plan, so the summary must be redrawn
  window.scrollTo({top: document.getElementById('quote').offsetTop - 80, behavior:'smooth'});
}

function fieldError(id, msg, html){
  const f = document.getElementById(id); if(!f) return;
  f.setAttribute('aria-invalid','true');
  const e = document.createElement('p'); e.className='ferr'; e.id = id+'-err'; e.setAttribute('role','alert');
  if(html) e.innerHTML = msg; else e.textContent = msg;
  f.setAttribute('aria-describedby', e.id);
  f.insertAdjacentElement('afterend', e);
  f.addEventListener('input', ()=>{ e.remove(); f.removeAttribute('aria-invalid'); }, {once:true});
  f.addEventListener('change', ()=>{ e.remove(); f.removeAttribute('aria-invalid'); }, {once:true});
}
function clearFieldErrors(scope){
  document.querySelectorAll('#'+scope+' .ferr').forEach(e=>e.remove());
  document.querySelectorAll('#'+scope+' [aria-invalid]').forEach(f=>f.removeAttribute('aria-invalid'));
}
function validateStep1(){
  const make = document.getElementById('v-make').value;
  const year = document.getElementById('v-year').value;
  const odo  = document.getElementById('v-odo').value;
  const model = (document.getElementById('v-model').value||'').trim();
  clearFieldErrors('step-1');
  const errs = [];
  if(!make) errs.push(['v-make','Please select the vehicle make.']);
  if(!model || model.length < 2) errs.push(['v-model','Please enter the vehicle model, for example Ranger, Corolla or X5.']);
  if(!year) errs.push(['v-year','Please select the year of manufacture.']);
  if(odo === '' || isNaN(parseInt(odo,10)) || parseInt(odo,10) < 0) errs.push(['v-odo','Please enter the current odometer reading in kilometres.']);
  if(!fuelChosen() && state.product!=='roadside') errs.push(['fuel-opts','Please choose what your car runs on.']);
  if(!state.driveSet && state.product!=='roadside') errs.push(['drv-opts','Please choose 2WD or 4WD/AWD.']);
  if(errs.length){ errs.forEach(([id,m])=>fieldError(id,m)); document.getElementById(errs[0][0]).focus(); return false; }
  state.year = year; state.odo = String(parseInt(odo,10)); state.model = model; checkModelListed();
  recalcCategory();
  return true;
}

// Vehicle + cover details sent to n8n with every PaymentIntent (lands in Stripe metadata)
function vehiclePayload(){
  // Compact on purpose: n8n packs the order into one Stripe metadata value (500 char limit).
  return {
    vehicleMake: state.make, vehicleModel: state.model, vehicleYear: state.year,
    odometer: state.odo, drive: state.awd ? '4WD/AWD' : '2WD', fuel: state.fuel,
    cat: state.cat, level: state.product==='absolute' ? state.level : state.product==='endurance' ? 'Opt'+state.eopt : state.product==='totalcover' ? 'TC'+state.tlevel : state.product==='ev' ? 'EV'+state.evplan : '', tcPlus: state.product==='totalcover' && !!state.tcPlus,
    duration: state.duration, roadside: state.roadside, awd: state.awd
  };
}


// === WARRANTY SIGN-UP QUESTIONS (Integrity lodgement requirements) ===
function isWarrantySale(){ return state.product !== 'roadside'; }
function syncWarrantyOnly(){
  document.querySelectorAll('#w-extra .wo').forEach(el=>{ el.style.display = isWarrantySale() ? '' : 'none'; });
  document.querySelectorAll('#w-extra .ro').forEach(el=>{ el.style.display = isWarrantySale() ? 'none' : ''; });
}
function radioVal(name){ const r=document.querySelector('input[name="'+name+'"]:checked'); return r ? r.value : ''; }
function qualifyingAnswers(){ return [1,2,3,4,5,6].map(i=>radioVal('q'+i)); }
function vcrRequired(){
  if(!isWarrantySale()) return false;
  if(radioVal('p-from') === 'private') return true;
  if(state.product === 'totalcover') return !(radioVal('p-buying') === 'yes' && radioVal('p-from') === 'dealer');
  return false;
}
function syncPurchase(){
  const from = radioVal('p-from'), dealer = from === 'dealer';
  const w = document.getElementById('purchase-wrap'); if(!w) return;
  w.style.display = from ? 'block' : 'none';
  document.getElementById('dealer-name-group').style.display = dealer ? '' : 'none';
  document.getElementById('proof-group').style.display = dealer ? '' : 'none';
  document.getElementById('c-pdate-label').textContent = radioVal('p-buying') === 'yes' ? 'Purchase date (or expected delivery date) *' : 'Purchase date *';
}
function syncVcrNotice(){
  const req = vcrRequired();
  const box = document.getElementById('vcr-required'), tag = document.getElementById('c-vcr-tag'), hint = document.getElementById('c-vcr-hint');
  if(box) box.style.display = req ? 'block' : 'none';
  const head = box && box.querySelector('strong'); if(head) head.textContent = (state.product==='totalcover' && radioVal('p-from')!=='private') ? 'Total Cover needs a Vehicle Condition Report unless you are buying the car from a licensed dealer now.' : 'Because the car was bought privately, Integrity needs a vehicle condition report.';
  if(tag) tag.textContent = req ? '(required for private purchases)' : '(upload if you have one)';
  if(hint) hint.style.display = (!req && radioVal('p-from')==='dealer') ? '' : 'none';
}
document.addEventListener('change', e=>{
  if(e.target && e.target.id === 'c-rs-yearonly'){
    const y = e.target.checked;
    document.getElementById('c-rs-pdate').style.display = y ? 'none' : '';
    document.getElementById('c-rs-pyear').style.display = y ? '' : 'none';
    document.getElementById('c-rs-pdate-label').textContent = y ? 'Year you bought it *' : 'When did you buy it? *';
  }
  if(e.target && /^q[1-6]$/.test(e.target.name)){
    const stop=document.getElementById('q-stop');
    if(stop) stop.style.display = qualifyingAnswers().includes('no') ? 'block' : 'none';
  }
  if(e.target && e.target.name === 'p-ew'){
    document.getElementById('ew-date-wrap').style.display = e.target.value==='yes' ? 'block' : 'none';
    document.getElementById('ew-note').style.display = e.target.value==='no' ? 'none' : 'block';
  }
  if(e.target && (e.target.name === 'p-buying' || e.target.name === 'p-from')) syncPurchase();
  if(e.target && e.target.name === 'p-buying') syncVcrNotice();
  if(e.target && e.target.name === 'p-from'){
    syncVcrNotice();
    if(e.target.value === 'private' && !document.getElementById('c-vcr').files[0] && window.mdsTrack) window.mdsTrack('vcr_required_flagged', { purchaseFrom: 'private' });
  }
});
function fileToPayload(file, maxDim, quality){
  return new Promise((resolve,reject)=>{
    if(!file) return resolve(null);
    const name = (file.name||'upload').replace(/[^\w.\-]/g,'_').slice(0,60);
    if(file.type && file.type.indexOf('image/')===0){
      const img = new Image(); const url = URL.createObjectURL(file);
      img.onload = ()=>{
        const s = Math.min(1, maxDim/Math.max(img.width,img.height));
        const c = document.createElement('canvas'); c.width=Math.round(img.width*s); c.height=Math.round(img.height*s);
        c.getContext('2d').drawImage(img,0,0,c.width,c.height); URL.revokeObjectURL(url);
        resolve({ name: name.replace(/\.\w+$/,'')+'.jpg', type:'image/jpeg', data: c.toDataURL('image/jpeg', quality).split(',')[1] });
      };
      img.onerror = ()=>reject(new Error('Could not read the photo. Please try a different image.'));
      img.src = url;
    } else {
      if(file.size > 8*1024*1024) return reject(new Error('That file is too large (max 8 MB). Please upload a smaller copy or a photo of it.'));
      const fr = new FileReader();
      fr.onload = ()=>resolve({ name, type: file.type||'application/octet-stream', data: String(fr.result).split(',')[1] });
      fr.onerror = ()=>reject(new Error('Could not read that file. Please try a different copy.'));
      fr.readAsDataURL(file);
    }
  });
}
function validateSignup(){
  const v = id => (document.getElementById(id).value||'').trim();
  const rego = v('c-rego').toUpperCase().replace(/\s+/g,'');
  if(!/^[A-Z0-9]{2,9}$/.test(rego)) return 'Please enter the vehicle registration number.';
  if(!v('c-regostate')) return 'Please select the state the vehicle is registered in.';
  const street = v('c-street');
  if(/^\s*(p\.?\s*o\.?\s*box|gpo\b|locked bag|private bag)/i.test(street)) return 'Please enter the street address where the vehicle is kept. A PO Box cannot be used on the warranty schedule.';
  if(!/\d/.test(street) || !/[A-Za-z]{3,}/.test(street) || street.toLowerCase() === v('c-suburb').toLowerCase()) return 'Please enter your full street address, including the number and street name (for example 12 Example Street). The suburb on its own is not enough for the warranty schedule.';
  if(!isWarrantySale()){
    const yo = document.getElementById('c-rs-yearonly').checked;
    const d = yo ? v('c-rs-pyear') : v('c-rs-pdate');
    if(!d) return yo ? 'Please choose the year you bought the vehicle.' : 'Please enter roughly when you bought the vehicle, or tick "I only know the year".';
    if(!yo && d > new Date().toISOString().slice(0,10)) return 'The purchase date is in the future. Please check it.';
    if(state.year && d.slice(0,4) < String(state.year-1)) return 'The purchase date is earlier than the vehicle\'s build year. Please check it.';
    const rp = parseInt(v('c-rs-pprice').replace(/[^\d]/g,''),10);
    if(!(rp >= 100 && rp <= 2000000)) return 'Please enter roughly what you paid for the vehicle, in dollars (for example 15000).';
    return '';
  }
  const vin = v('c-vin').toUpperCase().replace(/\s+/g,'');
  if(!/^[A-HJ-NPR-Z0-9]{17}$/.test(vin)) return 'Please enter the 17-character VIN (it does not contain the letters I, O or Q).';
  if(!radioVal('p-buying')) return 'Please tell us whether you are buying the vehicle now.';
  if(!radioVal('p-from')) return 'Please tell us whether the vehicle was bought privately or from a dealer.';
  const pd = v('c-pdate'), today = new Date().toISOString().slice(0,10);
  if(radioVal('p-from')==='dealer' && v('c-dealer').length < 2) return 'Please enter the name of the dealer you bought the vehicle from.';
  if(!/^\d{4}-\d{2}-\d{2}$/.test(pd)) return 'Please enter the purchase date' + (radioVal('p-buying')==='yes' ? ' (or the date you expect to take delivery).' : '.');
  if(radioVal('p-buying')!=='yes' && pd > today) return 'The purchase date is in the future. If you are buying the vehicle now, answer Yes to "Are you buying this vehicle now?".';
  if(pd > new Date(Date.now()+60*864e5).toISOString().slice(0,10)) return 'The purchase date must be within the next 60 days.';
  if(state.year && pd.slice(0,4) < String(state.year-1)) return 'The purchase date is earlier than the vehicle\'s build year. Please check it.';
  const pp = parseInt(v('c-pprice').replace(/[^\d]/g,''),10);
  if(!(pp >= 500 && pp <= 2000000)) return 'Please enter the purchase price in dollars (for example 18500).';
  const ew = radioVal('p-ew');
  if(!ew) return 'Please tell us whether the vehicle is still covered by a manufacturer\'s or dealer warranty.';
  if(ew==='yes' && !v('c-ew-end')) return 'Please enter the date the existing warranty ends, so your cover can start the day after.';
  if(ew==='yes' && v('c-ew-end') < new Date().toISOString().slice(0,10)) return 'That end date is in the past. If the existing warranty has already ended, choose "No, it has ended".';
  const qa = qualifyingAnswers();
  if(qa.includes('')) return 'Please answer all six questions under "Before you buy, please confirm".';
  if(qa.includes('no')) return "Based on your answers, we can't sell this warranty online. Please request a callback instead.";
  return '';
}
function signupPayload(){
  const v = id => (document.getElementById(id).value||'').trim();
  const p = { rego: v('c-rego').toUpperCase().replace(/\s+/g,''), regoState: v('c-regostate'), street: v('c-street'), company: v('c-company') };
  if(!isWarrantySale()){
    const yo = document.getElementById('c-rs-yearonly').checked;
    p.purchaseDate = yo ? v('c-rs-pyear') : v('c-rs-pdate');
    p.purchasePrice = String(parseInt(v('c-rs-pprice').replace(/[^\d]/g,''),10)||'');
  }
  if(isWarrantySale()){
    p.vin = v('c-vin').toUpperCase().replace(/\s+/g,'');
    p.buyingNow = radioVal('p-buying'); p.purchaseFrom = radioVal('p-from');
    p.dealerName = p.purchaseFrom==='dealer' ? v('c-dealer') : '';
    p.purchaseDate = v('c-pdate'); p.purchasePrice = String(parseInt(v('c-pprice').replace(/[^\d]/g,''),10)||'');
    p.vcrRequired = vcrRequired();
    p.existingWarranty = radioVal('p-ew'); p.existingWarrantyEnd = p.existingWarranty==='yes' ? v('c-ew-end') : '';
    p.qualifying = qualifyingAnswers().map(a=>a==='yes'?'Y':'N').join(''); p.qualifyingAt = new Date().toISOString();
  }
  return p;
}

// === STRIPE INIT ===
// The payment form loads without creating anything in Stripe. The Stripe payment record is created
// only when the customer presses Pay (submitPayment), so people who look at the price and leave
// no longer show up as "incomplete" payments.
// Stripe's script loads async. On a slow connection, or where a browser blocks third-party scripts, it may not be ready
// when the customer reaches payment. Never throw: wait for it, then tell the customer clearly if it still isn't there.
function stripeReady(ms){ return new Promise(res=>{ const t0=Date.now(); (function w(){ if(window.Stripe) return res(true); if(Date.now()-t0>ms) return res(false); setTimeout(w,250); })(); }); }
async function ensurePayForm(){
  if(paymentElement) return true;
  const load = document.getElementById('payment-loading'); if(load) load.style.display='block';
  const ok = await stripeReady(12000);
  if(load) load.style.display='none';
  if(ok){ try{ initStripe(); return true; }catch(e){} }
  showError('The secure card form did not load. This is usually a slow connection, or a browser privacy setting blocking it. <a href="#" onclick="retryPayForm();return false">Try again</a>, or call <a href="tel:0485007300">0485 007 300</a> and we will take your order over the phone.', true);
  return false;
}
async function retryPayForm(){ const el=document.getElementById('payment-message'); if(el) el.style.display='none'; if(await ensurePayForm()) setPayLabel(); }
let payMethod = '';   // what the customer picked in the payment form: 'card', 'klarna', 'google_pay', ...
function setPayLabel(){
  try{
    const t = document.getElementById('pay-btn-text'), n = document.getElementById('pay-klarna-note');
    const total = calcTotal().total;
    if(payMethod === 'klarna'){
      t.textContent = 'Continue with Klarna';
      if(n){
        const part = (Math.round(total * 100) / 4 / 100).toLocaleString('en-AU', { minimumFractionDigits:2, maximumFractionDigits:2 });
        n.innerHTML = (total <= KLARNA_MAX ? '<b>4 interest-free payments of $' + part + '</b>, one every 2 weeks. ' : '') + 'You finish on Klarna’s secure page after you tap the button. Subject to Klarna approval; fees may apply. <a href="https://www.klarna.com/au/payments/pay-in-4/" target="_blank" rel="noopener">How it works</a>';
        n.style.display = '';
      }
    } else {
      t.textContent = 'Pay ' + fmt(total) + ' securely';
      if(n) n.style.display = 'none';
    }
  }catch(e){}
}
function initStripe(){
  const amountCents = Math.round(calcTotal().total * 100);
  if(paymentElement){ try{ elements.update({ amount: amountCents }); }catch(e){} return; }
  stripe = Stripe(CONFIG.STRIPE_PK);
  elements = stripe.elements({ mode:'payment', amount: amountCents, currency:'aud', captureMethod:'automatic_async' });
  // A list the customer chooses from (Card, Klarna, and Google Pay or Apple Pay where the phone has one), nothing pre-opened.
  const wallets = { googlePay: 'auto', applePay: 'auto' };
  try{
    paymentElement = elements.create('payment', { layout: { type:'accordion', defaultCollapsed:true, radios:true, spacedAccordionItems:true }, wallets });
  }catch(e){
    paymentElement = elements.create('payment', { layout: 'tabs', wallets });
  }
  paymentElement.mount('#payment-element');
  if(paymentElement.on) paymentElement.on('change', function(ev){
    payMethod = (ev && !ev.collapsed && ev.value && ev.value.type) || '';
    const sub = document.getElementById('pay-how-sub'); if(sub) sub.style.display = payMethod ? 'none' : '';
    setPayLabel();
  });
}

// === SAVE THIS QUOTE / UNFINISHED CHECKOUT ===
// Price is shown first with no details needed. Customers can ask for the quote by email, and if they
// start checkout and leave, the details they typed are kept so we can follow up (unless they opt out).
// What the customer looked at before saving: levels tried in order and whether they changed the term.
// Sent with the saved quote so the follow-up email can say where they stopped. Nothing here is shown to the customer.
const journey = { levels: [], terms: [] };
const PRODUCT_NAME = { absolute:'Absolute', totalcover:'Total Cover', endurance:'Endurance', ev:'EV Warranty', roadside:'Roadside' };
function curLevelLabel(){
  return state.product==='absolute' ? 'Level '+state.level : state.product==='totalcover' ? 'Level '+state.tlevel
    : state.product==='endurance' ? 'Option '+state.eopt : state.product==='ev' ? 'Plan '+state.evplan : '';
}
// Product name plus level, so "Endurance Option 2" is never mistaken for "Absolute Level 2"
function fullLevelLabel(){ const l = curLevelLabel(); return l ? (PRODUCT_NAME[state.product]||'') + ' ' + l : ''; }
(function(){
  const idOf = e => { for(let n = e.target; n && n !== document; n = n.parentElement){ if(n.id && (/^(lv[1-4]|tl[1-3]|eo[1-4]|ev[ACD])$/.test(n.id) || /^(d|rd|ed|td|vd)[1-5]$/.test(n.id))) return n.id; if(n.classList && n.classList.contains('product-sel')) return 'product'; } return ''; };
  document.addEventListener('click', e => {
    const id = idOf(e); if(!id) return;
    const isTerm = /^(d|rd|ed|td|vd)\d$/.test(id);
    const arr = isTerm ? journey.terms : journey.levels;
    const read = () => isTerm ? String(state.duration) : fullLevelLabel();
    if(!arr.length) arr.push(read());
    setTimeout(() => { const v = read(); if(v) arr.push(v); }, 0);
  }, true);
})();
const uniq = a => a.filter((v, i) => v && a.indexOf(v) === i);
function limitWords(){
  const b = document.getElementById(state.product==='absolute' ? 'lv'+state.level : state.product==='totalcover' ? 'tl'+state.tlevel : state.product==='endurance' ? 'eo'+state.eopt : state.product==='ev' ? 'ev'+state.evplan : '');
  const lim = b && b.querySelector('.lv-limit') ? b.querySelector('.lv-limit').textContent.replace(/\s+/g,' ').trim() : '';
  if(!lim) return '';
  if(/market/i.test(lim)) return 'the most it pays for one claim is the market value of your vehicle';
  const two = lim.match(/^\$([\d,]+) \/ \$([\d,]+)$/);
  if(two) return 'the most it pays for one claim is $' + two[1] + ' for ' + (state.product==='endurance' ? 'engine, gearbox, differential and turbo parts' : 'the battery, electric motor and major engine and drivetrain parts') + ' and $' + two[2] + ' for all other listed components';
  const one = lim.match(/^\$([\d,]+)\/claim$/);
  return one ? 'the most it pays for one claim is $' + one[1] : '';
}
// Plain-English line for the customer's quote email, built from the same limits the customer sees on screen.
function coverDescription(){
  if(state.product==='roadside' || !state.product) return '';
  const yrs = state.duration + (state.duration===1 ? ' year' : ' years');
  const lw = limitWords();
  const lv = curLevelLabel();
  if(state.product==='absolute') return 'Absolute Warranty. Category ' + state.cat + ' is the price group for your make and model, not a level of cover. ' + lv + ': ' + lw + '. Term: ' + yrs + '.';
  if(state.product==='totalcover') return 'Total Cover ' + (state.tcPlus ? 'Plus' : 'Standard') + '. Category ' + state.cat + ' is the price group for your make and model, not a level of cover. ' + lv + ': ' + lw + '. Term: ' + yrs + '.';
  if(state.product==='endurance') return 'Endurance Warranty ' + lv + ': ' + lw + '. Term: ' + yrs + '.';
  if(state.product==='ev') return 'EV Warranty ' + (state.fuel==='ev' ? 'Electric' : 'Hybrid') + ' ' + lv + ': ' + lw + '. Term: ' + yrs + '.';
  return '';
}
function journeyPayload(){
  return { viewed: uniq(journey.levels).slice(0,6).join(', '), finalChoice: fullLevelLabel(), termPath: uniq(journey.terms).slice(0,5).join(', '), termTouched: journey.terms.length ? 'changed' : 'default', coverDesc: coverDescription() };
}
function quoteLeadPayload(extra){
  const t = calcTotal();
  return Object.assign({ product: productLabel(), total: t.total, page: location.pathname,
    ...vehiclePayload(), ...journeyPayload(),
    restore: { p: state.product, lv: state.level, eo: state.eopt, tl: state.tlevel, tp: !!state.tcPlus, ev: state.evplan },
    at: new Date().toISOString() }, extra);
}
function postQuoteLead(body){
  if(!CONFIG.SAVE_QUOTE_ON) return Promise.resolve(new Response('{"ok":false}'));
  return fetch(CONFIG.N8N_SAVE_QUOTE, { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify(body) });
}
function toggleSaveQuote(){
  const w = document.getElementById('sq-wrap'); if(!w) return;
  const open = w.style.display === 'none';
  w.style.display = open ? 'block' : 'none';
  if(open){ const f = document.getElementById('sq-first'); if(f) f.focus(); if(window.mdsTrack) window.mdsTrack('save_quote_open', { value: calcTotal().total, currency:'AUD', product: productLabel() }); }
}
async function submitSaveQuote(){
  const v = id => (document.getElementById(id).value||'').trim();
  const msg = document.getElementById('sq-msg'), btn = document.getElementById('sq-btn');
  const first = v('sq-first'), email = v('sq-email'), phone = v('sq-phone').replace(/[^\d+]/g,'');
  msg.className = 'sq-msg';
  if(v('sq-hp')) return;
  if(first.length < 2){ msg.textContent = 'Please enter your first name.'; return; }
  if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)){ msg.textContent = 'Please enter a valid email address.'; return; }
  if(phone && !/^(\+?61|0)4\d{8}$/.test(phone)){ msg.textContent = 'Please check the mobile number (for example 0412 345 678), or leave it blank.'; return; }
  if(!document.getElementById('sq-ok').checked){ msg.textContent = 'Please tick the box so we are allowed to email you this quote.'; return; }
  btn.disabled = true; btn.textContent = 'Sending…';
  try{
    const r = await postQuoteLead(quoteLeadPayload({ action:'save', first, email, phone, contactOk:true }));
    const d = await r.json().catch(()=>({}));
    if(!r.ok || d.ok === false) throw new Error('save failed');
    msg.className = 'sq-msg ok';
    msg.textContent = 'Sent. Check your inbox for your quote' + (d.ref ? ' (reference ' + d.ref + ')' : '') + '. You can come back and buy it any time, or call us on 0485 007 300.';
    btn.textContent = 'Sent ✓';
    ['c-first','c-email','c-phone'].forEach((id,i)=>{ const el=document.getElementById(id); const val=[first,email,v('sq-phone')][i]; if(el && !el.value && val) el.value = val; });
    if(window.mdsTrack) window.mdsTrack('save_quote', { value: calcTotal().total, currency:'AUD', product: productLabel() });
  }catch(e){
    btn.disabled = false; btn.textContent = 'Email me this quote';
    msg.textContent = 'Sorry, that did not send. Please try again or call 0485 007 300.';
  }
}
let lastCheckoutLead = '';
function captureCheckoutLead(){
  if(window.mdsPayLink) return; // staff pay links are already on file
  const v = id => ((document.getElementById(id)||{}).value||'').trim();
  // Roadside-only buyers are not followed up: the notice and tick box are hidden for them, so treat it as opted out.
  const optOut = state.product === 'roadside' || !!(document.getElementById('c-nofollow') && document.getElementById('c-nofollow').checked);
  const first = v('c-first'), last = v('c-last'), email = v('c-email'), phone = v('c-phone').replace(/[^\d+]/g,'');
  const okEmail = /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email), okPhone = /^(\+?61|0)4\d{8}$/.test(phone);
  if(!first || !(okEmail || okPhone)) return;
  const sig = [first,last,okEmail?email:'',okPhone?phone:'',optOut,calcTotal().total,productLabel()].join('|');
  if(sig === lastCheckoutLead) return;
  lastCheckoutLead = sig;
  postQuoteLead(quoteLeadPayload({ action:'checkout', first, last, email: okEmail?email:'', phone: okPhone?phone:'', contactOk: !optOut })).catch(()=>{});
}
document.addEventListener('change', e=>{
  if(e.target && ['c-first','c-last','c-email','c-phone','c-nofollow'].includes(e.target.id)) captureCheckoutLead();
});

// === PAYMENT SUBMIT ===
async function submitPayment(){
  const btn = document.getElementById('pay-btn');
  const msg = document.getElementById('payment-message');
  const first = document.getElementById('c-first').value.trim();
  const last  = document.getElementById('c-last').value.trim();
  const email = document.getElementById('c-email').value.trim();
  const phone = document.getElementById('c-phone').value.trim();
  const suburb = document.getElementById('c-suburb').value.trim();
  const stateV = document.getElementById('c-state').value;
  const postcode = document.getElementById('c-postcode').value.trim();
  const accepted = document.getElementById('pay-accept').checked;

  const missing = [['your first name',first],['your last name',last],['your email',email],['your mobile number',phone],['the suburb',suburb],['the state',stateV],['the postcode',postcode]].filter(x=>!x[1]).map(x=>x[0]);
  if(missing.length){ showError('Please add ' + missing.join(', ') + '. Tap Back to fix it.'); return; }
  const signupErr = validateSignup();
  if(signupErr){ showError(signupErr); return; }
  if(!/^\d{4}$/.test(postcode)){ showError('Please enter a valid 4-digit Australian postcode.'); return; }
  if(!accepted){
    showError(isWarrantySale() ? 'Please tick the box above to confirm you have read the warranty PDS and terms and agree to them. Then tap Pay again.' : 'Please tick the box above to confirm you have read the roadside key terms and agree to them. Then tap Pay again.');
    const t = document.getElementById('pay-terms'); if(t){ t.style.outline='2px solid #c0392b'; setTimeout(()=>{ t.style.outline=''; }, 3500); }
    return;
  }
  state.termsAcceptedAt = new Date().toISOString();
  if(!elements || !paymentElement){ btn.disabled = true; const ok = await ensurePayForm(); btn.disabled = false; if(!ok) return; }

  msg.style.display = 'none';
  btn.disabled = true;
  document.getElementById('pay-btn-text').innerHTML = '<span class="spinner"></span> Processing…';
  if(window.mdsTrack) window.mdsTrack('checkout_details', { value: calcTotal().total, currency:'AUD', product: productLabel() });

  const {base,awd,rs,total} = calcTotal();
  const amountCents = Math.round(total*100);
  try{ elements.update({ amount: amountCents }); }catch(e){}

  const {error} = await elements.submit();
  if(error){ showError(!payMethod ? 'Please choose how you want to pay. Tap Card or Klarna above, then fill it in.' : error.message); return; }

  let uploads = {};
  try{
    if(isWarrantySale()){
      const files = {};
      const odoFile = document.getElementById('c-odophoto').files[0];
      if(odoFile) files.odoPhoto = await fileToPayload(odoFile, 1600, 0.8);
      const vcrFile = document.getElementById('c-vcr').files[0];
      if(vcrFile) files.vcr = await fileToPayload(vcrFile, 2000, 0.85);
      const proofFile = radioVal('p-from')==='dealer' ? document.getElementById('c-proof').files[0] : null;
      if(proofFile) files.proof = await fileToPayload(proofFile, 2000, 0.85);
      if(!files.odoPhoto && !files.vcr && !files.proof){ uploads = { uploadId:'', uploadStatus:'pending', vcrProvided:false, proofProvided:false }; }
      else {
      // Files go to a separate n8n intake (emailed to admin@); only the upload id travels with the payment.
      try{
        const ur = await fetch(CONFIG.N8N_UPLOAD, { method:'POST', headers:{'Content-Type':'application/json'},
          body: JSON.stringify({ customerName: first+' '+last, email, phone, rego: document.getElementById('c-rego').value.trim().toUpperCase(), vehicle: [state.make, state.model, state.year].join(' '), files }) });
        const uj = await ur.json(); uploads = { uploadId: uj.uploadId || '', uploadStatus: ur.ok ? 'received' : 'failed' };
      } catch(err){ uploads = { uploadId:'', uploadStatus:'failed' }; }
      uploads.vcrProvided = !!files.vcr && uploads.uploadStatus === 'received';
      uploads.proofProvided = !!files.proof && uploads.uploadStatus === 'received';
      if(!files.odoPhoto && uploads.uploadStatus === 'received') uploads.uploadStatus = 'pending';
      }
    }
  } catch(e){ showError(e.message); return; }

  let clientSecret;
  try{
    const res = await fetch(CONFIG.N8N_CREATE_INTENT,{
      method:'POST', headers:{'Content-Type':'application/json'},
      body:JSON.stringify({
        amount: amountCents,
        customerName: first+' '+last,
        email, phone,
        product: productLabel(),
        firstName:first, lastName:last, suburb, state:stateV, postcode,
        termsAccepted: true, termsAcceptedAt: state.termsAcceptedAt, pdsVersion: state.product==='endurance' ? 'IENDI V2.2' : state.product==='totalcover' ? 'IITOC V1.2' : state.product==='ev' ? 'IEVWI V1.1' : 'IABSI V3.5',
        ...vehiclePayload(), ...signupPayload(), ...uploads,
        quoteRef: (window.mdsPayLink && window.mdsPayLink.ref) || ''
      })
    });
    const data = await res.json();
    clientSecret = data.clientSecret;
  } catch(e){ showError('We could not start your payment, and nothing has been charged. Please tap Pay again. If it keeps happening, call 0485 007 300.'); return; }
  if(!clientSecret){ showError('We could not start your payment, and nothing has been charged. Please tap Pay again. If it keeps happening, call 0485 007 300.'); return; }

  // Enhanced conversions: carry the customer's details across Stripe's redirect so
  // /confirmation.html can send hashed user_data with the purchase conversion.
  try{ sessionStorage.setItem('mds_ec', JSON.stringify({ email, phone, first, last, suburb, state: stateV, postcode })); }catch(e){}

  const result = await stripe.confirmPayment({
    elements, clientSecret,
    confirmParams:{
      return_url: window.location.origin+'/confirmation.html?amount='+(amountCents/100)+(isWarrantySale() && uploads.uploadStatus !== 'received' ? '&photo=pending' : '')+(isWarrantySale() && radioVal('p-from')==='dealer' && !uploads.proofProvided ? '&proof=pending' : ''),
      payment_method_data:{billing_details:{name:first+' '+last, email, phone, address:{city:suburb,state:stateV,postal_code:postcode,country:'AU'}}}
    }
  });
  if(result.error) showError(result.error.message);
}

function showError(msg, html){
  const el = document.getElementById('payment-message');
  el.style.display='block'; if(html) el.innerHTML = msg; else el.textContent = msg;
  const btn = document.getElementById('pay-btn');
  btn.disabled=false;
  setPayLabel();
  // The message sits just above the Pay button; bring it into view so the customer always sees why nothing happened.
  try{ el.scrollIntoView({block:'center', behavior:'smooth'}); el.focus({preventScroll:true}); }catch(e){}
}

// Endurance T&Cs: if the hosted PDF is not up yet, do not show a dead link at checkout.
window.END_TERMS_OK = true;
fetch('/docs/integrity-endurance-warranty-pds-v2.2.pdf',{method:'HEAD'}).then(r=>{ window.END_TERMS_OK = r.ok && /pdf/i.test(r.headers.get('content-type')||''); }).catch(()=>{ window.END_TERMS_OK = false; });
function startEndurance(){
  selectProduct('endurance');
  goStep(1);
  document.getElementById('quote').scrollIntoView({behavior:'smooth'});
  window.mdsTrack && window.mdsTrack('endurance_start', {});
}
function startWarranty(){
  if(state.product==='roadside') selectProduct('absolute');
  goStep(1);
  document.getElementById('quote').scrollIntoView({behavior:'smooth'});
  window.mdsTrack && window.mdsTrack('warranty_start', {});
}
function startRoadsideOnly(){
  selectProduct('roadside');
  goStep(3);
  window.mdsTrack && window.mdsTrack('roadside_only_start', {});
}

// === CALLBACK / QUOTE REQUEST (lead capture) ===
let callbackReturnStep = 1;
let callbackSource = '';
// New categories (quote by callback until the online quote flow is built)
const CAT_LABELS = {"caravan": "Caravan Warranty", "jetski": "Jetski Warranty", "marine": "Marine Warranty", "motorbike": "Motorbike Warranty", "motorhome": "Motorhome Warranty", "machinery": "Machinery Warranty", "truck": "Truck Warranty"};
function showCallback(from){
  callbackSource = from || '';
  callbackReturnStep = (from === 'absolute') ? 4 : (from === 'endurance' || from === 'apply') ? 2 : 1;
  // Prefill from wizard state where possible
  const first = document.getElementById('c-first'); if(first && first.value && !document.getElementById('cb-first').value) document.getElementById('cb-first').value = first.value;
  const last  = document.getElementById('c-last');  if(last  && last.value  && !document.getElementById('cb-last').value)  document.getElementById('cb-last').value  = last.value;
  const email = document.getElementById('c-email'); if(email && email.value && !document.getElementById('cb-email').value) document.getElementById('cb-email').value = email.value;
  const phone = document.getElementById('c-phone'); if(phone && phone.value && !document.getElementById('cb-phone').value) document.getElementById('cb-phone').value = phone.value;
  const stateSel = document.getElementById('c-state'); if(stateSel && stateSel.value) document.getElementById('cb-state').value = stateSel.value;
  const cbm = document.getElementById('cb-model'); if(cbm && !cbm.value && state.model) cbm.value = state.model;
  const intro = document.getElementById('cb-intro');
  if(from === 'roadside') intro.textContent = 'Just want roadside assistance? Leave your details and a MyDriveShield consultant will call you within one business day to set up 3-Star or 5-Star cover. You don’t need a warranty.';
  else if(from === 'apply' && applyFor) intro.textContent = 'Application for ' + applyFor.name + ' ' + applyFor.lab + ' (' + applyFor.lim + '). Leave your details and we will ask Integrity whether they will accept your ' + [state.year, state.make, state.model].filter(Boolean).join(' ') + '. We contact you with the answer. Nothing is charged now.';
  else if(from === 'hybrid-ev') intro.textContent = 'Hybrid or electric vehicle? Leave your details and a MyDriveShield consultant will contact you within one business day with details of Integrity\'s Total Cover and EV warranty options for your vehicle.';
  else if(from === 'endurance') intro.textContent = 'Endurance Warranty pricing is customised to your vehicle and coverage option. Leave your details and a MyDriveShield consultant will contact you within one business day with a personalised quote.';
  else if(CAT_LABELS[from]) intro.textContent = 'Leave your details and a MyDriveShield consultant will call you within one business day with a quote for the Integrity ' + CAT_LABELS[from] + '. In the notes, tell us the make, model, year and hours or kilometres.';
  else if(from === 'absolute') intro.textContent = 'Not ready to pay today? Leave your details and a MyDriveShield consultant will call you within one business day to confirm eligibility and finalise your cover.';
  else intro.textContent = 'Leave your details and a MyDriveShield consultant will call you within one business day with a personalised quote.';
  const instantBox = document.getElementById('cb-instant');
  if(instantBox){
    instantBox.style.display = (from === 'endurance' || from === 'apply') ? 'none' : 'block';
    const it = document.getElementById('cb-instant-text'), ib = instantBox.querySelector('a.btn');
    const CAT_PAGES = {caravan:'/caravan-warranty/', jetski:'/jet-ski-warranty/', marine:'/boat-warranty/', motorbike:'/motorbike-warranty/', motorhome:'/motorhome-warranty/', machinery:'/machinery-warranty/', truck:'/truck-warranty/'};
    if(it && !it.dataset.d) it.dataset.d = it.innerHTML;
    if(CAT_PAGES[from]){
      if(it) it.innerHTML = '<strong>Just after a price?</strong> You do not need to wait for a call. Answer a few quick questions and see your ' + CAT_LABELS[from].toLowerCase() + ' price straight away.';
      if(ib){ ib.setAttribute('href', CAT_PAGES[from] + '?price=1'); ib.onclick = null; ib.removeAttribute('onclick'); }
    } else {
      if(it) it.innerHTML = it.dataset.d;
      if(ib){ ib.setAttribute('href', '#quote'); ib.onclick = function(){ cbInstantQuote(); return false; }; }
    }
  }
  for(let i=1;i<=4;i++){ const el=document.getElementById('step-'+i); if(el) el.style.display='none'; }
  document.getElementById('step-callback').style.display='block';
  document.getElementById('cb-success').style.display='none';
  document.getElementById('callback-form').style.display='block';
  window.mdsTrack && window.mdsTrack('callback_form_open', { source: from || 'direct' });
  window.scrollTo({top: document.getElementById('quote').offsetTop - 80, behavior:'smooth'});
}
// Instant-quote prompt: send price-seekers back to the wizard instead of waiting on email
function cbInstantQuote(){
  window.mdsTrack && window.mdsTrack('callback_instant_quote_click', { source: callbackSource || 'direct' });
  if(callbackSource==='roadside'){ startRoadsideOnly(); } else { goStep(1); }
  const q=document.getElementById('quote'); if(q) window.scrollTo({top:q.offsetTop-80,behavior:'smooth'});
}
(function(){
  const notes=document.getElementById('cb-notes');
  if(!notes) return;
  const re=/(price|pricing|quote|cost|how much)/i;
  let fired=false;
  notes.addEventListener('input',function(){
    const hint=document.getElementById('cb-price-hint');
    if(!hint) return;
    if(re.test(notes.value) && callbackSource!=='endurance'){
      hint.style.display='block';
      if(!fired){ fired=true; window.mdsTrack && window.mdsTrack('callback_price_keyword', {}); }
    } else { hint.style.display='none'; }
  });
})();
// goStep() hides only step-1..4, so make sure the callback card is hidden when navigating
(function(){
  const _goStep = goStep;
  goStep = function(n){ const cb=document.getElementById('step-callback'); if(cb) cb.style.display='none'; return _goStep(n); };
})();

function attributionData(){
  const q = new URLSearchParams(location.search);
  const keys = ['gclid','gbraid','wbraid','utm_source','utm_medium','utm_campaign','utm_term','utm_content'];
  const out = {};
  keys.forEach(k=>{ const v = q.get(k) || sessionStorage.getItem('mds_'+k); if(v){ out[k]=v; try{ sessionStorage.setItem('mds_'+k, v);}catch(e){} } });
  out.landing = location.href.split('#')[0];
  out.referrer = document.referrer || '';
  return out;
}
// Capture attribution on first load so it survives in-page navigation
try{ attributionData(); }catch(e){}

async function submitCallback(e){
  e.preventDefault();
  const msg = document.getElementById('cb-message');
  const btn = document.getElementById('cb-btn');
  const v = id => (document.getElementById(id).value || '').trim();
  const first=v('cb-first'), last=v('cb-last'), phone=v('cb-phone'), email=v('cb-email'), stateV=v('cb-state'), contact=v('cb-contact');
  const consent = document.getElementById('cb-consent').checked;
  msg.style.display='none';
  if(document.getElementById('cb-website').value){ return; } // honeypot
  if(!first||!last||!phone||!email||!stateV){ msg.style.display='block'; msg.textContent='Please fill in all required fields.'; return; }
  if(!/^(\+?61|0)[2-9]\d{8}$/.test(phone.replace(/[\s\-()]/g,''))){ msg.style.display='block'; msg.textContent='Please enter a valid Australian phone number.'; return; }
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)){ msg.style.display='block'; msg.textContent='Please enter a valid email address.'; return; }
  if(!contact){ msg.style.display='block'; msg.textContent='Please choose how you would like us to contact you: email, SMS or phone call.'; return; }
  if(!consent){ msg.style.display='block'; msg.textContent='Please tick the consent box so we are allowed to contact you.'; return; }

  btn.disabled = true;
  document.getElementById('cb-btn-text').innerHTML = '<span class="spinner"></span> Sending…';

  const applying = callbackSource==='apply' && applyFor;
  const est = (!applying && callbackSource!=='roadside' && !CAT_LABELS[callbackSource] && (state.product==='endurance' || state.product==='totalcover' || state.product==='ev' || (state.product==='absolute' && ABSOLUTE[state.cat] && ABSOLUTE[state.cat][state.level]))) ? calcTotal().total : 0;
  const product = applying ? 'APPLICATION (outside criteria): '+applyFor.name+' '+applyFor.lab+' '+state.duration+'yr' : CAT_LABELS[callbackSource] ? CAT_LABELS[callbackSource]+' (quote request — confirm details on call)'
                : callbackSource==='roadside' ? 'Roadside Assistance ONLY (3 or 5 Star — confirm on call)'
                : (state.product==='totalcover' || state.product==='ev') ? productLabel()+(state.roadside!=='none'?' + '+state.roadside.replace('star',' ')+' Star Roadside':'')
                : state.product==='endurance' ? 'Endurance Warranty Option '+state.eopt+' '+state.duration+'yr'+(state.roadside!=='none'?' + '+state.roadside.replace('star',' ')+' Star Roadside':'')
                : 'Absolute Warranty Cat '+state.cat+' Level '+state.level+' '+state.duration+'yr'+(state.roadside!=='none'?' + '+state.roadside.replace('star',' ')+' Star Roadside':'');
  const notes = [
    'WEBSITE CALLBACK REQUEST',
    applying ? 'APPLY IN ASPIRE: '+applyFor.name+' '+applyFor.lab+'. Vehicle is outside the level criteria, use the APPLY button. No price was shown.' : '',
    'Preferred contact: '+v('cb-contact')+' ('+v('cb-time')+')',
    (window.mdsCbSel && CAT_LABELS[callbackSource]) ? 'Selected on site: '+window.mdsCbSel.text+(window.mdsCbSel.value ? ' | Price shown on site: $'+window.mdsCbSel.value.toLocaleString('en-AU')+' incl. GST' : '') : (est ? 'Indicative price shown on site: $'+est.toLocaleString('en-AU')+' incl. GST' : 'Price: on enquiry'),
    v('cb-notes') ? 'Customer note: '+v('cb-notes') : '',
    'Consent given: '+new Date().toISOString()
  ].filter(Boolean).join(' | ');

  const payload = {
    source: 'website-quote',
    leadType: 'private-callback',
    partner: { firstName:'Website', lastName:'Callback', email:'info@mydriveshield.com.au', phone:'', company:'mydriveshield.com.au', type:'website' },
    client: { firstName:first, lastName:last, email:email, phone:phone, state:stateV, preferredContact:v('cb-contact'), bestTime:v('cb-time') },
    vehicle: { make:state.make||'', model:v('cb-model')||state.model||'', year:state.year||'', odo:state.odo||'', awd:!!state.awd, category:state.cat },
    productInterest: product,
    estimatedValue: est || ((window.mdsCbSel && CAT_LABELS[callbackSource]) ? window.mdsCbSel.value : null) || est,
    notes: notes,
    consent: { marketingContact:true, privacy:true, timestamp:new Date().toISOString(), text:document.querySelector('label[for="cb-consent"]').textContent.trim() },
    attribution: attributionData(),
    submittedAt: new Date().toISOString()
  };

  try{
    const res = await fetch(CONFIG.N8N_PARTNER_LEAD, { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(payload) });
    if(!res.ok) throw new Error('Server error '+res.status);
    document.getElementById('callback-form').style.display='none';
    document.getElementById('cb-success').style.display='block';
    const selVal = (window.mdsCbSel && CAT_LABELS[callbackSource]) ? window.mdsCbSel.value : 0;
    window.mdsTrack && window.mdsTrack('quote_request', { value: est || selVal || 0, currency:'AUD', product: CAT_LABELS[callbackSource] ? callbackSource : state.product, lead_source: 'website-quote' });
  }catch(err){
    msg.style.display='block';
    msg.textContent='Sorry, we could not send your request. Please call 0485 007 300 or email info@mydriveshield.com.au.';
    btn.disabled=false;
    document.getElementById('cb-btn-text').textContent='Request My Callback →';
  }
}

// === STAFF MODE AND PAY LINKS ===
// Staff sign in at /staff/ (one-time link emailed to their own address), then build a quote here with ?staff=1.
// At the last step, staff email the customer a link instead of taking payment. The link (?q=...) reopens this
// checkout at the payment step with the quote filled in. n8n reprices every quote and every payment server-side.
const STAFF_KEY = 'mds_staff';
function staffSession(){
  try{ const s = JSON.parse(localStorage.getItem(STAFF_KEY)||'null'); if(s && s.sid && s.exp > Date.now()) return s; }catch(e){}
  return null;
}
const staffMode = /[?&]staff=1\b/.test(location.search) ? staffSession() : null;
let _goStepStaff = null;
function staffModeChanged(){
  const isP = !!(staffMode && staffMode.type==='partner');
  const partnerPays = isP && (state.product==='roadside' || partnerBuyDisc()) && radioVal('st-mode')==='partner';
  const emailOptional = partnerPays && state.product==='roadside';
  // Staff choose how the conversation started; partners confirm their own client asked for the quote.
  const bw = document.getElementById('st-basis-wrap'); if(bw) bw.style.display = isP ? 'none' : '';
  const bp = document.getElementById('st-basis-partner'); if(bp) bp.style.display = (isP && !partnerPays) ? '' : 'none';
  const cw = document.getElementById('st-consent-wrap'); if(cw) cw.style.display = partnerPays ? 'none' : '';
  const lab = document.getElementById('st-email-label'); if(lab) lab.textContent = emailOptional ? 'Customer email (optional)' : (partnerPays ? 'Customer email * (the warranty is issued in their name)' : 'Customer email *');
  const btn = document.getElementById('st-send'); if(btn && !btn.disabled) btn.textContent = partnerPays ? 'Email the pay link to me' : 'Email the pay link';
}
if(/[?&]staff=1\b/.test(location.search) && !staffMode) location.replace('/staff/');
// Staff quotes, pay links and ?classic=1 are one long page: no full-screen snapping or wheel paging (it skipped the quote questions and made the page flicker).
if(/[?&](staff=1|classic=1)\b/.test(location.search) || /[?&]q=[A-Za-z0-9_-]{16,64}/.test(location.search)) document.documentElement.classList.add('no-snap');

function partnerFig(){
  if(!staffMode || staffMode.type!=='partner' || !staffMode.partner || state.product!=='roadside') return null;
  const t = staffMode.partner[state.roadside==='star5' ? 'star5' : 'star3']; return t ? t[state.duration-1] : null;
}
// Partners: roadside at their own price; warranty quotes only if their login has warranty switched on (staffMode.warranty).
// Warranty quotes from partners are at the list price. Their referral fee is 15% of the warranty (incl. 4WD/AWD surcharge)
// plus, for a roadside add-on, their roadside commission at the website price (25%). n8n recalculates it; this is for display.
const isPartnerMode = () => !!(staffMode && staffMode.type==='partner');
const partnerWarrantyOn = () => isPartnerMode() && !!staffMode.warranty;
const fmt2 = n => '$'+Number(n).toLocaleString('en-AU',{minimumFractionDigits: n%1 ? 2 : 0, maximumFractionDigits:2});
// Dealer model B (v5, 07/12/2026): a partner with buyDisc collects from their customer and pays MyDriveShield the list price less buyDisc
// on the warranty (incl. 4WD/AWD), plus 75% of any roadside add-on. n8n recalculates it; this is for display.
const partnerBuyDisc = () => (isPartnerMode() && staffMode.warranty && staffMode.buyDisc > 0 && staffMode.buyDisc <= 0.35) ? staffMode.buyDisc : 0;
function partnerWarrantyBuy(p){ return Math.ceil((p.base+p.awd)*(1-partnerBuyDisc()) + p.rs*0.75); }
function partnerWarrantyFee(p){ const r = (staffMode && staffMode.rate > 0 && staffMode.rate <= 0.35) ? staffMode.rate : 0.15; return Math.round((r*(p.base+p.awd) + p.rs/4)*100)/100; }
// Staff and Joe may discount down to the lowest price, where MyDriveShield earns nothing (Integrity cost: 56% of the
// warranty list price, $55 of the 4WD/AWD surcharge, half the roadside price). Never shown to partners.
function staffFloor(p){ return Math.ceil(p.base*0.56 + (p.awd ? 55 : 0) + p.rs/2); }
function staffPriceHint(){
  const h = document.getElementById('st-price-hint'); if(!h) return;
  const p = calcTotal(), floor = staffFloor(p), v = parseFloat((document.getElementById('st-price').value||'').replace(/[^\d.]/g,''));
  let t = 'List price '+fmt(p.total)+'. Lowest '+fmt(floor)+' (MyDriveShield earns nothing at that price).';
  if(Number.isFinite(v) && v < p.total && v >= floor) t += ' Discount '+fmt2(Math.round((p.total-v)*100)/100)+'.';
  if(Number.isFinite(v) && (v > p.total || v < floor)) t += ' This price is outside the allowed range.';
  h.textContent = t;
}
function quoteSnapshot(){
  const pf = partnerFig();
  return { partnerPrice: pf ? pf.price : 0, make: state.make, model: state.model, year: state.year, odo: state.odo, fuel: state.fuel, awd: !!state.awd, cat: state.cat,
    product: state.product, level: state.level, eopt: state.eopt, tlevel: state.tlevel, tcPlus: !!state.tcPlus, evplan: state.evplan,
    duration: state.duration, roadside: state.roadside, label: productLabel(), total: calcTotal().total };
}
function quoteSummaryText(q){
  const veh = state.product==='roadside' ? '' : [q.make, q.model, q.year].filter(Boolean).join(' ')+', '+parseInt(q.odo||0,10).toLocaleString('en-AU')+' km, '+(q.awd?'4WD/AWD':'2WD')+'. ';
  const rs = (state.product!=='roadside' && q.roadside!=='none') ? ' + '+(q.roadside==='star5'?'5 Star':'3 Star')+' Roadside' : '';
  return veh + q.label + ((state.product==='roadside' || /\d+\s*yr/i.test(q.label)) ? '' : ', '+q.duration+(q.duration===1?' year':' years')) + rs + '. Total '+fmt(q.total)+' incl. GST.';
}

function showStaffStep(){
  if(isPartnerMode() && !partnerWarrantyOn() && state.product!=='roadside'){ selectProduct('roadside'); return _goStepStaff(1); }
  if(state.product==='roadside' && state.roadside==='none') selectRoadside('star3');
  for(let i=1;i<=4;i++){
    const el = document.getElementById('step-'+i); if(el) el.style.display = 'none';
    const dot = document.getElementById('dot-'+i); if(dot){ dot.classList.toggle('active', i===4); dot.classList.toggle('done', i<4); }
  }
  const cb = document.getElementById('step-callback'); if(cb) cb.style.display = 'none';
  const pf = partnerFig();
  const parts = calcTotal();
  const pWarranty = isPartnerMode() && state.product!=='roadside';
  document.getElementById('st-summary').textContent = pf
    ? state.roadside.replace('star','')+' Star Roadside Assistance, '+state.duration+(state.duration===1?' year':' years')+'. Your price to the customer: '+fmt(pf.price)+' incl. GST (maximum '+fmt(pf.max)+').'
    : quoteSummaryText(quoteSnapshot()) + (pWarranty ? ' Your referral fee if your client buys: '+fmt2(partnerWarrantyFee(parts))+', paid after the 30-day cooling-off period.' : '');
  // Discount box: staff and Joe only, never partners.
  const pw = document.getElementById('st-price-wrap');
  if(pw){ pw.style.display = isPartnerMode() ? 'none' : ''; document.getElementById('st-price').value = parts.total; staffPriceHint(); }
  document.getElementById('st-qs-wrap').style.display = isPartnerMode() ? 'none' : '';
  if(isPartnerMode()){ const st = document.getElementById('st-qs'); if(st) st.checked = false; }
  const pm = document.getElementById('st-mode'); pm.style.display = (pf || (pWarranty && partnerBuyDisc())) ? 'block' : 'none';
  if(!pf && pWarranty && partnerBuyDisc()){
    document.getElementById('st-fig-a').textContent = 'You earn a referral fee of '+fmt2(partnerWarrantyFee(parts))+', paid after the 30-day cooling-off period.';
    document.getElementById('st-fig-b').textContent = 'You pay MyDriveShield '+fmt(partnerWarrantyBuy(parts))+' and collect from your customer (list price '+fmt(parts.total)+'). The warranty is issued in your customer\'s name and we email you a copy of the schedule.'; }
  if(pf){ document.getElementById('st-fig-a').textContent = 'You earn '+fmt(pf.commission)+' commission, paid 14 days after the customer pays.';
          document.getElementById('st-fig-b').textContent = 'You pay MyDriveShield '+fmt(pf.buy)+' and keep the difference. We email you the schedule once paid.'; }
  staffModeChanged();
  document.querySelectorAll('#st-details .st-wo').forEach(e=>{ e.style.display = state.product==='roadside' ? 'none' : ''; });
  document.getElementById('st-done').style.display = 'none';
  document.getElementById('st-message').style.display = 'none';
  document.getElementById('st-send').disabled = false;
  document.getElementById('step-staff').style.display = 'block';
  curStep = 4;
  window.scrollTo({top: document.getElementById('quote').offsetTop - 80, behavior:'smooth'});
}

if(staffMode){
  _goStepStaff = goStep;
  goStep = function(n){
    const sc = document.getElementById('step-staff'); if(sc) sc.style.display = 'none';
    if(state.product==='roadside'){ if(n===4 && curStep===3 && !vehicleEntered()) return _goStepStaff(1); if(n===2 && curStep===1) n = 4; }
    if(n===4){ if(!validateStep1()) return; return showStaffStep(); }
    return _goStepStaff(n);
  };
  const bar = document.createElement('div');
  bar.setAttribute('role','region'); bar.setAttribute('aria-label','Staff mode');
  bar.style.cssText = 'position:sticky;top:0;z-index:999;background:#0B2545;color:#fff;font:600 13px/1.4 system-ui,sans-serif;padding:8px 16px;display:flex;gap:12px;justify-content:center;align-items:center;flex-wrap:wrap';
  const who = String(staffMode.business||staffMode.name||'').replace(/[<>&"]/g,'');
  bar.innerHTML = '<span>'+(staffMode.type==='partner'
      ? 'Partner: '+who+'. '+(partnerWarrantyOn() ? 'Warranty and roadside quotes.' : 'Roadside assistance quotes.')
      : 'Staff mode: '+String(staffMode.name||'').replace(/[<>&"]/g,'')+'. Build the quote, then email the customer a pay link.')+'</span>'
    + ((staffMode.type!=='partner' || partnerWarrantyOn()) ? '<a href="#quote" onclick="startWarranty();return false;" style="color:#FDBA74">Warranty quote</a><a href="#quote" onclick="startRoadsideOnly();return false;" style="color:#FDBA74">Roadside only</a>' : '')
    + '<a href="/staff/" style="color:#FDBA74">My quotes</a><a href="/staff/?signout=1" style="color:#FDBA74">Sign out</a>';
  document.body.prepend(bar);
  document.title = 'Staff quote | MyDriveShield';
  setTimeout(()=>{ if(staffMode.type==='partner' && !partnerWarrantyOn()) startRoadsideOnly(); else startWarranty(); }, 0);
}

async function staffSendLink(){
  const msg = document.getElementById('st-message');
  const v = id => (document.getElementById(id).value||'').trim();
  let first=v('st-first'), last=v('st-last'), email=v('st-email'), phone=v('st-phone'), note=v('st-note');
  const basis = radioVal('st-basis');
  const mode = (staffMode.type==='partner' && (state.product==='roadside' || partnerBuyDisc()) && radioVal('st-mode')==='partner') ? 'partner' : 'customer';
  const emailNeeded = !(mode==='partner' && state.product==='roadside');
  const err = t => { msg.style.display='block'; msg.textContent=t; };
  msg.style.display='none';
  if(!first||!last||!phone||(emailNeeded&&!email)) return err(emailNeeded ? 'Please fill in the customer\'s name, email and mobile.' : 'Please fill in the customer\'s name and mobile.');
  if(email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return err('Please check the email address.');
  if(!/^(\+?61|0)[2-9]\d{8}$/.test(phone.replace(/[\s\-()]/g,''))) return err('Please enter a valid Australian phone number.');
  if(mode==='customer' && !basis) return err('Please say how the conversation started.');
  if(mode==='customer' && !document.getElementById('st-consent').checked) return err('Please tick the box to confirm the customer asked for this quote.');
  // Optional details taken on the call. The customer sees them prefilled on the payment page and confirms them there.
  const details = { street:v('st-street'), company:v('st-company'), suburb:v('st-suburb'), postcode:v('st-postcode'), state:v('st-state'),
    rego:v('st-rego').toUpperCase().replace(/\s/g,''), regoState:v('st-regostate'), pdate:v('st-pdate'), pprice:v('st-pprice').replace(/[^\d]/g,'') };
  if(state.product!=='roadside') Object.assign(details, { vin:v('st-vin').toUpperCase().replace(/\s/g,''), buying:v('st-buying'), from:v('st-from'), dealer:v('st-dealer'),
    ew:v('st-ew'), ewEnd:v('st-ewend'), qsYes: document.getElementById('st-qs').checked });
  Object.keys(details).forEach(k=>{ if(details[k]==='' || details[k]===false) delete details[k]; });
  if(details.postcode && !/^\d{4}$/.test(details.postcode)) return err('The postcode should be 4 digits.');
  if(details.vin && !/^[A-HJ-NPR-Z0-9]{17}$/.test(details.vin)) return err('The VIN should be 17 characters, with no I, O or Q.');
  if(details.ewEnd && details.ew!=='yes') return err('A warranty end date was entered, so choose Yes for the existing warranty question.');
  if(isPartnerMode()) delete details.qsYes; // the client answers the six questions themselves
  // Staff and Joe: optional discount. The server checks it again against the list price and the lowest price.
  let price = null;
  if(!isPartnerMode()){
    const parts = calcTotal();
    const pv = parseFloat((document.getElementById('st-price').value||'').replace(/[^\d.]/g,''));
    if(!Number.isFinite(pv)) return err('Please enter the price to the customer.');
    const pc = Math.round(pv*100)/100;
    if(pc > parts.total) return err('The price cannot be more than the list price of '+fmt(parts.total)+'.');
    if(pc < staffFloor(parts)) return err('The price cannot be less than '+fmt(staffFloor(parts))+'.');
    if(pc !== parts.total) price = pc;
  }
  const s = staffSession(); if(!s){ location.href = '/staff/'; return; }
  const btn = document.getElementById('st-send'); btn.disabled = true; btn.textContent = 'Sending...';
  try{
    const res = await fetch(CONFIG.N8N_STAFF, { method:'POST', headers:{'Content-Type':'application/json'},
      body: JSON.stringify({ action:'create', sid: s.sid, quote: quoteSnapshot(), customer:{ first, last, email, phone }, basis, note, mode, details, price }) });
    const d = await res.json();
    if(!d.ok){
      btn.disabled = false; btn.textContent = 'Email the pay link';
      if(d.code==='session'){ try{ localStorage.removeItem(STAFF_KEY); }catch(e){} location.href = '/staff/'; return; }
      return err(d.error || 'The quote could not be sent.');
    }
    btn.textContent = 'Sent';
    email = d.payTo || email;
    const done = document.getElementById('st-done');
    done.innerHTML = '<strong>Sent to '+email.replace(/[<>&"]/g,'')+'.</strong> Quote '+d.ref+', '+fmt(d.total)+' incl. GST, valid until '+d.expires+'.'+(d.commission ? (isPartnerMode() && state.product!=='roadside' ? ' Referral fee if paid: ' : ' Commission if paid: ')+fmt2(d.commission)+'.' : '')+'<br>'
      + 'Link: <input id="st-link" readonly value="'+d.link+'" style="width:100%;margin:6px 0;font-size:13px"> <button type="button" class="btn btn-outline" style="padding:6px 12px;font-size:13px" onclick="navigator.clipboard&&navigator.clipboard.writeText(document.getElementById(\'st-link\').value);this.textContent=\'Copied\'">Copy link</button> '
      + '<button type="button" class="btn btn-outline" style="padding:6px 12px;font-size:13px" onclick="location.href=\'/?staff=1#quote\'">New quote</button>';
    done.style.display = 'block';
  }catch(e){ btn.disabled = false; btn.textContent = 'Email the pay link'; err('Could not reach the quote server. Check your connection and try again.'); }
}

// Customer opens the "Buy online" link from their saved-quote email: /?sq=SQ-XXXXXX
// Takes them straight back to their own quote at the details step, so they do not start again.
(function(){
  const m = location.search.match(/[?&]sq=(SQ-[A-Z0-9]{6})\b/); if(!m || staffMode || /[?&]q=/.test(location.search)) return;
  const ref = m[1];
  const set = (id,v)=>{ const e=document.getElementById(id); if(e && v!=null && v!=='') e.value = v; };
  fetch(CONFIG.N8N_SAVE_QUOTE, { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ action:'load', ref }) })
    .then(r=>r.json()).then(d=>{
      if(!d || !d.ok || !d.quote) return; // unknown or expired: the normal quote opens
      const q = d.quote, r = q.restore || {};
      if(!q.make || !r.p) return;
      set('v-make', q.make); onMakeChange(); set('v-model', q.model); set('v-year', q.year); set('v-odo', q.odo);
      if(q.fuel){ set('v-fuel', q.fuel); state.fuelManual = true; }
      recalcCategory();
      if(r.p!=='roadside') setDrive(!!q.awd, true);
      selectProduct(r.p);
      goStep(2);
      if(r.p==='absolute' && r.lv) selectLevel(r.lv);
      if(r.p==='endurance' && r.eo) selectEndOption(r.eo);
      if(r.p==='totalcover' && r.tl){ setTcPlus(!!r.tp); selectTcLevel(r.tl); }
      if(r.p==='ev' && r.ev) selectEvPlan(r.ev);
      if(q.duration) selectDuration(q.duration);
      if(q.roadside) selectRoadside(q.roadside);
      goStep(3);
      set('c-first', d.first); set('c-email', d.email);
      const s3 = document.getElementById('step-3');
      if(s3){ const b = document.createElement('div');
        b.style.cssText = 'margin:0 0 18px;padding:14px 16px;border-radius:var(--r-sm);background:#EEF6FF;border:1px solid #BFDBFE;font-size:14px;line-height:1.5;color:var(--gray-700)';
        b.textContent = 'Welcome back'+(d.first ? ', '+String(d.first).replace(/[<>&"]/g,'') : '')+'. Your quote is ready. Add your details to finish. The final price is confirmed at checkout.';
        s3.insertBefore(b, s3.firstChild); }
      if(window.mdsScreens && window.mdsScreens.open) window.mdsScreens.open(); // phone and desktop quote screens: show the restored quote, not the first screen
    }).catch(()=>{});
})();

// Customer opens a pay link: /?q=<token>
(function(){
  const m = location.search.match(/[?&]q=([A-Za-z0-9_-]{16,64})/); if(!m || staffMode) return;
  const token = m[1];
  const set = (id,v)=>{ const e=document.getElementById(id); if(e && v!=null) e.value = v; };
  function expired(text){
    showCallback('contact');
    document.getElementById('cb-intro').textContent = text;
  }
  fetch(CONFIG.N8N_STAFF, { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ action:'quote', q: token }) })
    .then(r=>r.json()).then(async d=>{
      if(!d.ok && d.code==='paid') return expired('This quote has already been paid. Thank you. If you need help, call 0485 007 300.');
      if(!d.ok) return expired(d.code==='expired'
        ? 'This quote link has expired. Leave your details and we will call you to confirm the price, or call 0485 007 300.'
        : 'We could not open this quote link. Leave your details and we will call you, or call 0485 007 300.');
      const q = d.quote;
      window.mdsPayLink = { ref: d.ref, total: d.total, override: !!d.override, plan: q.roadside, duration: q.duration, q };
      if(d.override){
        // Partner price or staff discount: charge the quoted price for this exact cover only; the payment is
        // re-checked against the saved quote server-side. Any change to the cover falls back to the list price.
        const _calcTotal = calcTotal;
        const same = q2 => state.product===q2.product && state.duration===q2.duration && (state.roadside||'none')===(q2.roadside||'none')
          && (q2.product==='roadside' || (!!state.awd===!!q2.awd
            && (q2.product!=='absolute' || state.level===q2.level) && (q2.product!=='endurance' || state.eopt===q2.eopt)
            && (q2.product!=='totalcover' || (state.tlevel===q2.tlevel && !!state.tcPlus===!!q2.tcPlus)) && (q2.product!=='ev' || state.evplan===q2.evplan)));
        calcTotal = function(){ const p = window.mdsPayLink, l = _calcTotal();
          if(!(p && p.override && same(p.q))) return l;
          if(state.product==='roadside') return { base:0, awd:0, rs:p.total, total:p.total, list:l.total };
          // Warranty discount: shown as a lower warranty price so the price lines still add up to the total.
          return Object.assign({}, l, { base: Math.round((l.base - (l.total - p.total))*100)/100, total:p.total, list:l.total }); };
      }
      set('v-make', q.make); onMakeChange(); set('v-model', q.model); set('v-year', q.year); set('v-odo', q.odo);
      if(q.fuel){ set('v-fuel', q.fuel); state.fuelManual = true; }
      recalcCategory();
      if(q.product!=='roadside') setDrive(!!q.awd, true);
      selectProduct(q.product);
      goStep(2);
      if(q.product==='absolute') selectLevel(q.level);
      if(q.product==='endurance') selectEndOption(q.eopt);
      if(q.product==='totalcover'){ setTcPlus(q.tcPlus); selectTcLevel(q.tlevel); }
      if(q.product==='ev') selectEvPlan(q.evplan);
      selectDuration(q.duration);
      if(q.roadside) selectRoadside(q.roadside);
      goStep(3);
      const c = d.customer||{};
      set('c-first', c.first); set('c-last', c.last); set('c-email', c.email); set('c-phone', c.phone);
      // Stripe.js loads async; a pay link reaches the payment step before a normal visitor would, so wait for it (up to 15 s).
      for(let i=0; i<150 && typeof Stripe==='undefined'; i++) await new Promise(r=>setTimeout(r,100));
      goStep(4);
      if(d.override){ const back = document.querySelector('#step-4 .step-back'); if(back) back.style.display = 'none';
        const _gs = goStep; goStep = function(n){ return n===4 ? _gs(4) : undefined; }; }
      const now = calcTotal().total;
      const b = document.getElementById('paylink-banner');
      const esc2 = t => String(t||'').replace(/[<>&"]/g,'');
      // Details the consultant took on the call: prefill them so the customer only has to check, tick and pay.
      const dt = (d.details && typeof d.details==='object' && Object.keys(d.details).length) ? d.details : null;
      if(dt){
        const pick = (name,val)=>{ if(!val) return; const r = document.querySelector('input[name="'+name+'"][value="'+val+'"]'); if(r){ r.checked = true; r.dispatchEvent(new Event('change',{bubbles:true})); } };
        set('c-street', dt.street); set('c-company', dt.company); set('c-suburb', dt.suburb); set('c-postcode', dt.postcode); set('c-state', dt.state);
        set('c-rego', dt.rego); set('c-regostate', dt.regoState);
        if(q.product==='roadside'){ set('c-rs-pdate', dt.pdate); set('c-rs-pprice', dt.pprice); }
        else {
          set('c-vin', dt.vin); pick('p-buying', dt.buying); pick('p-from', dt.from); set('c-dealer', dt.dealer);
          set('c-pdate', dt.pdate); set('c-pprice', dt.pprice); pick('p-ew', dt.ew); if(dt.ew==='yes') set('c-ew-end', dt.ewEnd);
          if(dt.qsYes===true){
            const items = [1,2,3,4,5,6].map(i=>{ pick('q'+i,'yes'); const r = document.querySelector('input[name="q'+i+'"]'); return r ? r.closest('.q-item') : null; }).filter(Boolean);
            const hide = [document.getElementById('q-head'), document.getElementById('q-sub')].concat(items).filter(Boolean);
            const box = document.getElementById('q-prefilled');
            if(box && items.length===6){
              hide.forEach(e=>{ e.style.display = 'none'; });
              box.innerHTML = '<strong>Recorded on your call'+(d.staffName ? ' with '+esc2(d.staffName) : '')+'.</strong> You answered Yes to the six "Before you buy" questions about servicing, exclusions, repair costs, your consumer rights and finance. <a href="#" id="q-review" style="color:var(--accent);font-weight:700">Review or change my answers</a>';
              box.style.display = 'block';
              document.getElementById('q-review').addEventListener('click', e=>{ e.preventDefault(); hide.forEach(x=>{ x.style.display = ''; }); box.style.display = 'none'; });
            }
          }
        }
        const note = document.getElementById('pl-confirm-note'); if(note){ if(dt.qsYes !== true) note.textContent = 'We filled in the details you gave us on the call. Please check them above. By ticking the box below you also confirm they are correct.'; note.style.display = 'block'; }
      }
      b.innerHTML = (d.mode==='partner' ? '<strong>Pay link '+d.ref+'</strong> for your customer '+esc2((d.customer||{}).first)+' '+esc2((d.customer||{}).last)+', valid until '+d.expires+'.<br>'
                                         : '<strong>Your quote '+d.ref+'</strong>'+(d.staffName ? ' from '+esc2(d.staffName) : '')+', valid until '+d.expires+'.<br>')
        + quoteSummaryText(quoteSnapshot()).replace(/[<>&]/g,'')
        + (d.override && q.product!=='roadside' && calcTotal().list > d.total ? '<br>This price includes a discount of '+fmt2(Math.round((calcTotal().list - d.total)*100)/100)+' off the list price of '+fmt2(calcTotal().list)+'.' : '')
        + (Math.round(now)!==Math.round(d.total) ? '<br><strong>The price has changed since your quote was prepared</strong> (quoted '+fmt(d.total)+'). The price above is the current price. Call 0485 007 300 if you have a question.' : '')
        + (d.partner && d.mode!=='partner' ? '<br>'+esc2(d.staffName)+' receives a commission from MyDriveShield if you buy.' : '')
        + (dt ? '<br>We have filled in the details you gave us on the call. Please check them, read the terms, tick the box and pay. Call 0485 007 300 if anything needs changing.'
              : '<br>Please check the details, complete the questions below, read the terms and pay. Call 0485 007 300 if anything needs changing.');
      b.style.display = 'block';
      window.mdsTrack && window.mdsTrack('paylink_open', { ref: d.ref, value: now, currency:'AUD' });
      setTimeout(()=>document.getElementById('quote').scrollIntoView(), 60);
    }).catch(()=>expired('We could not open this quote link just now. Leave your details and we will call you, or call 0485 007 300.'));
})();

// Init
updatePrices();

// Hero photo rotation on desktop (01/12/2026): fades every 6 s, no slider controls.
// Extra photos load only after the page has finished loading, and never on phones (the photo is hidden there).
(function(){
  var box=document.getElementById('hx-media');
  if(!box||!matchMedia('(min-width:821px)').matches||matchMedia('(prefers-reduced-motion:reduce)').matches)return;
  var names=['mercedes','caravan','maserati','motorbike','landcruiser','boatjetski','sedan','motorhome','tesla','truck','machinery'];
  var alts={boatjetski:'A boat and a jet ski on trailers at a boat ramp',mercedes:'A Mercedes-Benz SUV',maserati:'A Maserati sedan',caravan:'A caravan',hilux:'A Toyota HiLux ute',motorbike:'A motorbike',boat:'A boat',landcruiser:'A LandCruiser 4WD',motorhome:'A motorhome',tesla:'An electric car',jetski:'A jet ski',truck:'A truck',sedan:'A BMW sedan',machinery:'A machine',porsche:'A sports car'};
  function start(){
    var slides=[box.querySelector('.hx-slide')],i=0;
    function make(n){var p=document.createElement('picture');p.className='hx-slide';
      p.innerHTML='<source type="image/webp" srcset="/img/hero/'+n+'-960.webp 960w, /img/hero/'+n+'-1440.webp 1440w, /img/hero/'+n+'-1920.webp 1920w" sizes="100vw"><img src="/img/hero/'+n+'-1920.jpg" alt="'+alts[n]+'" width="1920" height="1086" decoding="async">';
      box.appendChild(p);return p;}
    function ready(p,cb){var im=p.querySelector('img');if(im.complete&&im.naturalWidth)cb();else{im.addEventListener('load',cb,{once:true});im.addEventListener('error',function(){p.remove();},{once:true});}}
    function next(){
      var k=slides.length;if(k<names.length+1){slides.push(make(names[k-1]));}
      var n=(i+1)%slides.length,p=slides[n];
      ready(p,function(){if(!p.isConnected)return;slides[i].classList.remove('on');p.classList.add('on');i=n;setTimeout(next,6000);});
    }
    setTimeout(next,6000);
  }
  if(document.readyState==='complete')start();else addEventListener('load',start,{once:true});
})();

// Desktop: one mouse-wheel or trackpad flick moves one full screen (01/12/2026).
// CSS snapping handles the keyboard; this handles the wheel, which browsers otherwise snap back for small scrolls.
(function(){
  if(!matchMedia('(min-width:821px)').matches||document.documentElement.classList.contains('no-snap'))return;
  var hdr=document.getElementById('hdr');
  var secs=[document.getElementById('home'),document.querySelector('.hs-panel'),document.querySelector('footer')].filter(Boolean);
  if(secs.length<3)return;
  var lock=0,acc=0,quietT=null,gestureUsed=false;
  function H(){return hdr?hdr.offsetHeight:76;}
  function tops(){var h=H();return secs.map(function(e,i){return i===0?0:Math.round(e.getBoundingClientRect().top+scrollY-h);});}
  function cur(T){var y=scrollY,i=0;for(var k=0;k<T.length;k++){if(y>=T[k]-4)i=k;}return i;}
  addEventListener('wheel',function(e){
    if(e.ctrlKey||Math.abs(e.deltaY)<Math.abs(e.deltaX))return;
    var tgt=e.target;if(tgt.closest&&tgt.closest('.mdsc-panel,.menu.open,#quote'))return;
    var T=tops(),i=cur(T),y=scrollY,vh=innerHeight-H(),max=document.documentElement.scrollHeight-innerHeight;
    if(i>=secs.length)return;
    // Already in the footer (the last screen) and heading down: let the page scroll normally. Snapping back to the footer's top made the page bounce at the bottom.
    if(e.deltaY>0&&i===secs.length-1)return;
    var secH=(i<T.length-1?T[i+1]:max+vh)-T[i];
    // A section taller than the screen (e.g. answers opened): scroll normally inside it until its edge
    if(secH>vh+8){var down=e.deltaY>0;if((down&&y+vh<T[i]+secH-4)||(!down&&y>T[i]+4))return;}
    e.preventDefault();
    clearTimeout(quietT);quietT=setTimeout(function(){gestureUsed=false;acc=0;},180);
    if(Date.now()<lock||gestureUsed)return;
    acc+=e.deltaY;if(Math.abs(acc)<25)return;
    var n=acc>0?Math.min(i+1,T.length-1):(y>T[i]+4?i:Math.max(i-1,0));
    acc=0;gestureUsed=true;lock=Date.now()+650;
    var target=Math.min(T[n],max);if(Math.abs(target-y)>2)scrollTo({top:target,behavior:'smooth'});
  },{passive:false});
})();
