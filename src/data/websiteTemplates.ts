export type WebsiteTemplateCategory = "Retail" | "Portfolio" | "Food" | "Hospitality";

export interface WebsiteTemplate {
  id: string;
  name: string;
  category: WebsiteTemplateCategory;
  badge: string;
  description: string;
  stylePreset: string;
  initialPrompt: string;
  summary: string;
  html: string;
}

export const WEBSITE_TEMPLATE_CATEGORIES: Array<"All" | WebsiteTemplateCategory> = [
  "All",
  "Retail",
  "Portfolio",
  "Food",
  "Hospitality",
];

const JAIPUR_CHAI_HTML = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>Hawa Mahal Chai & Spice Co. — Jaipur</title>
<style>
  :root{--bg:#fbf8f3;--ink:#1f1b18;--muted:#6d6259;--card:#ffffff;--accent:#b45309;--accent2:#fef3c7;--border:rgba(31,27,24,.09)}
  *{box-sizing:border-box;margin:0;padding:0}
  body{font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;background:var(--bg);color:var(--ink);line-height:1.6}
  .wrap{max-width:1080px;margin:0 auto;padding:0 20px}
  header{position:sticky;top:0;background:rgba(251,248,243,.92);backdrop-filter:blur(10px);border-bottom:1px solid var(--border);z-index:20}
  nav{display:flex;align-items:center;justify-content:space-between;height:66px;gap:16px}
  .brand{font-weight:800;font-size:18px;letter-spacing:-.02em;color:var(--ink)}
  .links{display:flex;gap:22px;font-size:14px;color:var(--muted)}
  .links a{color:inherit;text-decoration:none}.links a:hover{color:var(--accent)}
  .btn{background:var(--ink);color:#fff;border:0;border-radius:999px;padding:10px 20px;font-size:13px;font-weight:600;cursor:pointer}
  .btn-outline{background:#fff;color:var(--ink);border:1px solid var(--border)}
  .hero{padding:64px 0 48px;display:grid;grid-template-columns:1.2fr .8fr;gap:36px;align-items:center}
  h1{font-size:clamp(34px,5vw,54px);line-height:1.06;letter-spacing:-.03em;margin-bottom:16px}
  .lead{font-size:17px;color:var(--muted);max-width:520px;margin-bottom:24px}
  .cta-row{display:flex;gap:12px;flex-wrap:wrap}
  .art{background:linear-gradient(145deg,#fef3c7,#fed7aa);border-radius:28px;padding:36px;display:flex;align-items:center;justify-content:center;border:1px solid rgba(180,83,9,.14)}
  .section{padding:44px 0}
  .sec-head{display:flex;align-items:end;justify-content:space-between;gap:16px;flex-wrap:wrap;margin-bottom:22px}
  h2{font-size:28px;letter-spacing:-.02em}
  .tabs{display:flex;gap:8px;flex-wrap:wrap}
  .tab{padding:7px 15px;border-radius:999px;border:1px solid var(--border);background:#fff;font-size:13px;cursor:pointer;color:var(--muted)}
  .tab.active{background:var(--accent);border-color:var(--accent);color:#fff}
  .grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:18px}
  .card{background:var(--card);border:1px solid var(--border);border-radius:20px;padding:20px;display:flex;flex-direction:column;gap:10px}
  .tag{font-size:11px;font-weight:600;color:var(--accent);text-transform:uppercase;letter-spacing:.06em}
  .price{font-size:20px;font-weight:800}
  .cart-bar{margin-top:20px;padding:16px 20px;border-radius:18px;background:var(--accent2);display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;font-size:14px}
  .form-card{background:#fff;border:1px solid var(--border);border-radius:24px;padding:28px;display:grid;gap:14px;max-width:620px}
  input,textarea{width:100%;padding:12px 14px;border-radius:12px;border:1px solid var(--border);font:inherit;font-size:14px}
  footer{padding:36px 0;border-top:1px solid var(--border);font-size:13px;color:var(--muted);margin-top:40px}
  .ok{color:#047857;font-size:13px;font-weight:600;display:none}
  @media(max-width:760px){.hero{grid-template-columns:1fr}.links{display:none}}
</style>
</head>
<body>
<header>
  <div class="wrap">
    <nav>
      <div class="brand">Hawa Mahal Chai</div>
      <div class="links"><a href="#catalog">Blends</a><a href="#story">Our Story</a><a href="#wholesale">Wholesale</a></div>
      <button class="btn" onclick="document.getElementById('wholesale').scrollIntoView({behavior:'smooth'})">Order Wholesale</button>
    </nav>
  </div>
</header>
<main class="wrap">
  <section class="hero">
    <div>
      <h1>Single-origin Assam &amp; heirloom Jaipur spice blends.</h1>
      <p class="lead">Small-batch loose-leaf masala chai, cardamom, saffron kahwa, and stone-ground haldi shipped fresh from Johari Bazaar across India.</p>
      <div class="cta-row">
        <button class="btn" onclick="document.getElementById('catalog').scrollIntoView({behavior:'smooth'})">Shop Blends</button>
        <button class="btn btn-outline" onclick="document.getElementById('story').scrollIntoView({behavior:'smooth'})">Read Story</button>
      </div>
    </div>
    <div class="art">
      <svg viewBox="0 0 220 220" width="190" height="190" fill="none">
        <ellipse cx="110" cy="182" rx="68" ry="12" fill="#d97706" fill-opacity=".22"/>
        <path d="M58 108h104l-10 56a20 20 0 0 1-20 16H88a20 20 0 0 1-20-16l-10-56Z" fill="#78350f"/>
        <path d="M58 108c0-6 23-10 52-10s52 4 52 10-23 10-52 10-52-4-52-10Z" fill="#f59e0b"/>
        <path d="M90 82c-8-14 8-22 0-36M114 78c-8-14 8-24 0-38M136 82c-8-14 8-20 0-34" stroke="#b45309" stroke-width="5" stroke-linecap="round"/>
      </svg>
    </div>
  </section>

  <section id="catalog" class="section">
    <div class="sec-head">
      <div><h2>Fresh Harvest Blends</h2><p style="color:var(--muted);font-size:14px">Filter by category and add to your sample bag.</p></div>
      <div class="tabs" id="tabs"></div>
    </div>
    <div class="grid" id="grid"></div>
    <div class="cart-bar">
      <span id="cartInfo"><strong>Sample bag:</strong> 0 items · ₹0</span>
      <button class="btn" id="clearCart" style="display:none">Clear Bag</button>
    </div>
  </section>

  <section id="story" class="section">
    <div class="card" style="padding:32px;background:#fff7ed">
      <span class="tag">Johari Bazaar · Since 1994</span>
      <h2 style="margin-top:6px">Three generations of spice roasting</h2>
      <p style="color:var(--muted);max-width:720px">Every batch combines second-flush Upper Assam CTC with green Idukki cardamom, Wayanad black pepper, and sun-dried ginger—hand-pounded in cool morning hours to protect delicate essential oils.</p>
    </div>
  </section>

  <section id="wholesale" class="section">
    <h2 style="margin-bottom:14px">Café &amp; Corporate Inquiries</h2>
    <form class="form-card" id="inqForm">
      <input required placeholder="Your name or café name" />
      <input required type="email" placeholder="Work email or phone" />
      <textarea rows="3" placeholder="Monthly volume estimate (e.g., 10 kg Royal Masala Chai)"></textarea>
      <div style="display:flex;align-items:center;gap:14px;flex-wrap:wrap">
        <button class="btn" type="submit">Request Sample Kit</button>
        <span class="ok" id="inqOk">Thank you! Our Jaipur team will reply within 24 hours.</span>
      </div>
    </form>
  </section>
</main>
<footer><div class="wrap">© Hawa Mahal Chai &amp; Spice Co. · Jaipur, Rajasthan · Free delivery above ₹799</div></footer>
<script>
const ITEMS=[
  {name:'Royal Jaipur Masala',cat:'Chai',price:420,desc:'Strong Assam CTC with green cardamom, clove, ginger & cinnamon.'},
  {name:'Kashmiri Saffron Kahwa',cat:'Tea',price:680,desc:'Delicate green tea kissed with Pampore saffron & roasted almonds.'},
  {name:'Lakadong Haldi Latte',cat:'Spice',price:390,desc:'High-curcumin turmeric blended with Tellicherry pepper & nutmeg.'},
  {name:'Rose Elaichi Chai',cat:'Chai',price:460,desc:'Pushkar rose petals paired with crushed Malabar elaichi.'},
  {name:'Malabar Black Pepper',cat:'Spice',price:340,desc:'Sun-dried whole Tellicherry peppercorns, pungent & aromatic.'},
  {name:'Nilgiri First Flush',cat:'Tea',price:540,desc:'Crisp highland loose leaf with floral citrus finish.'}
];
const CATS=['All','Chai','Tea','Spice'];
let activeCat='All',cart=[];
function renderTabs(){
  const el=document.getElementById('tabs');
  el.innerHTML='';
  CATS.forEach(c=>{
    const b=document.createElement('button');
    b.className='tab'+(c===activeCat?' active':'');
    b.textContent=c;
    b.onclick=()=>{activeCat=c;renderTabs();renderGrid();};
    el.appendChild(b);
  });
}
function renderGrid(){
  const g=document.getElementById('grid');
  g.innerHTML='';
  ITEMS.filter(i=>activeCat==='All'||i.cat===activeCat).forEach(item=>{
    const d=document.createElement('div');
    d.className='card';
    d.innerHTML='<span class="tag">'+item.cat+'</span><h3>'+item.name+'</h3><p style="font-size:13px;color:var(--muted);flex:1">'+item.desc+'</p><div style="display:flex;align-items:center;justify-content:space-between;margin-top:8px"><span class="price">₹'+item.price+'</span><button class="btn" style="padding:8px 14px;font-size:12px">Add</button></div>';
    d.querySelector('button').onclick=()=>{cart.push(item);updateCart();};
    g.appendChild(d);
  });
}
function updateCart(){
  const total=cart.reduce((s,i)=>s+i.price,0);
  document.getElementById('cartInfo').innerHTML='<strong>Sample bag:</strong> '+cart.length+' item'+(cart.length===1?'':'s')+' · ₹'+total.toLocaleString('en-IN');
  document.getElementById('clearCart').style.display=cart.length?'inline-block':'none';
}
document.getElementById('clearCart').onclick=()=>{cart=[];updateCart();};
document.getElementById('inqForm').onsubmit=(e)=>{e.preventDefault();document.getElementById('inqOk').style.display='inline';e.target.reset();};
renderTabs();renderGrid();
</script>
</body>
</html>`;

const DESIGN_STUDIO_HTML = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>Kora Studio — Brand & Product Design, Bengaluru</title>
<style>
  :root{--bg:#f4f8fc;--ink:#0f172a;--muted:#64748b;--card:#fff;--accent:#0ea5e9;--border:rgba(15,23,42,.08)}
  *{box-sizing:border-box;margin:0;padding:0}
  body{font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;background:var(--bg);color:var(--ink);line-height:1.6}
  .wrap{max-width:1080px;margin:0 auto;padding:0 20px}
  header{padding:18px 0}
  nav{background:#fff;border:1px solid var(--border);border-radius:18px;padding:12px 20px;display:flex;align-items:center;justify-content:space-between;gap:16px}
  .logo{font-weight:800;font-size:17px;letter-spacing:-.02em}
  .links{display:flex;gap:20px;font-size:14px;color:var(--muted)}
  .links a{color:inherit;text-decoration:none}.links a:hover{color:var(--ink)}
  .btn{background:var(--ink);color:#fff;border:0;border-radius:999px;padding:10px 20px;font-size:13px;font-weight:600;cursor:pointer}
  .hero{padding:58px 0 40px;max-width:780px}
  h1{font-size:clamp(36px,5.5vw,58px);line-height:1.05;letter-spacing:-.035em;margin-bottom:18px}
  .lead{font-size:18px;color:var(--muted);margin-bottom:28px}
  .filters{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:22px}
  .pill{padding:8px 16px;border-radius:999px;border:1px solid var(--border);background:#fff;font-size:13px;cursor:pointer;color:var(--muted)}
  .pill.active{background:var(--ink);color:#fff;border-color:var(--ink)}
  .grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:18px}
  .card{background:#fff;border:1px solid var(--border);border-radius:22px;padding:24px;display:flex;flex-direction:column;gap:12px;cursor:pointer;transition:transform .16s}
  .card:hover{transform:translateY(-2px)}
  .thumb{height:150px;border-radius:14px;display:flex;align-items:center;justify-content:center;font-weight:800;font-size:20px;color:#fff}
  .meta{font-size:12px;color:var(--accent);font-weight:600}
  .stats{display:grid;grid-template-columns:repeat(3,1fr);gap:14px;margin:48px 0}
  .stat{background:#0f172a;color:#fff;border-radius:22px;padding:24px}
  .stat strong{display:block;font-size:32px;letter-spacing:-.03em}
  .stat span{font-size:13px;color:#94a3b8}
  form{background:#fff;border:1px solid var(--border);border-radius:24px;padding:28px;display:grid;gap:12px;max-width:600px;margin-bottom:48px}
  input,textarea{width:100%;padding:12px 14px;border-radius:12px;border:1px solid var(--border);font:inherit;font-size:14px}
  .ok{color:#059669;font-size:13px;font-weight:600;display:none}
  @media(max-width:720px){.stats{grid-template-columns:1fr}.links{display:none}}
</style>
</head>
<body>
<div class="wrap">
  <header>
    <nav>
      <div class="logo">Kora Studio</div>
      <div class="links"><a href="#work">Work</a><a href="#contact">Contact</a></div>
      <button class="btn" onclick="document.getElementById('contact').scrollIntoView({behavior:'smooth'})">Book Call</button>
    </nav>
  </header>
  <section class="hero">
    <h1>Clear digital products &amp; expressive brand systems.</h1>
    <p class="lead">Independent studio in Indiranagar, Bengaluru partnering with fintech, climate, and consumer startups across India.</p>
    <button class="btn" onclick="document.getElementById('work').scrollIntoView({behavior:'smooth'})">View Selected Work</button>
  </section>
  <section id="work">
    <div class="filters" id="filters"></div>
    <div class="grid" id="grid"></div>
  </section>
  <div class="stats">
    <div class="stat"><strong>42+</strong><span>Products shipped across India</span></div>
    <div class="stat"><strong>6 wk</strong><span>Average brand-to-launch sprint</span></div>
    <div class="stat"><strong>₹45L+</strong><span>Startup funding raised by partners</span></div>
  </div>
  <section id="contact">
    <h2 style="margin-bottom:12px;font-size:28px">Start a project</h2>
    <form id="cForm">
      <input required placeholder="Your name" />
      <input required type="email" placeholder="Work email" />
      <textarea rows="3" placeholder="Tell us about your product, timeline, and budget range in ₹"></textarea>
      <div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap">
        <button class="btn" type="submit">Send Inquiry</button>
        <span class="ok" id="okMsg">Inquiry received — we will share slots shortly.</span>
      </div>
    </form>
  </section>
</div>
<script>
const WORK=[
  {title:'RupeeFlow',cat:'Product',color:'linear-gradient(135deg,#0284c7,#38bdf8)',desc:'Consumer UPI budgeting & SIP goal planner for young earners.'},
  {title:'Vana Harvest',cat:'Brand',color:'linear-gradient(135deg,#059669,#34d399)',desc:'Identity, packaging, and D2C web store for organic millets.'},
  {title:'Bhasha Deck',cat:'Product',color:'linear-gradient(135deg,#6366f1,#a78bfa)',desc:'Voice-first Hindi & Tamil learning companion app.'},
  {title:'Deccan Roasters',cat:'Brand',color:'linear-gradient(135deg,#b45309,#f59e0b)',desc:'Editorial packaging & café signage inspired by Chikkamagaluru estates.'}
];
let sel='All';
function render(){
  const f=document.getElementById('filters');f.innerHTML='';
  ['All','Product','Brand'].forEach(c=>{
    const b=document.createElement('button');b.className='pill'+(c===sel?' active':'');b.textContent=c;
    b.onclick=()=>{sel=c;render();};f.appendChild(b);
  });
  const g=document.getElementById('grid');g.innerHTML='';
  WORK.filter(w=>sel==='All'||w.cat===sel).forEach(w=>{
    const d=document.createElement('div');d.className='card';
    d.innerHTML='<div class="thumb" style="background:'+w.color+'">'+w.title+'</div><span class="meta">'+w.cat+'</span><h3>'+w.title+'</h3><p style="font-size:14px;color:var(--muted)">'+w.desc+'</p>';
    g.appendChild(d);
  });
}
document.getElementById('cForm').onsubmit=(e)=>{e.preventDefault();document.getElementById('okMsg').style.display='inline';e.target.reset();};
render();
</script>
</body>
</html>`;

const MUMBAI_CAFE_HTML = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>Kala Ghoda Brew House — Mumbai</title>
<style>
  :root{--bg:#f7f5f2;--ink:#1c1917;--muted:#78716c;--card:#fff;--accent:#0f766e;--border:rgba(28,25,23,.09)}
  *{box-sizing:border-box;margin:0;padding:0}
  body{font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;background:var(--bg);color:var(--ink);line-height:1.6}
  .wrap{max-width:1040px;margin:0 auto;padding:0 20px}
  header{padding:18px 0;border-bottom:1px solid var(--border)}
  nav{display:flex;justify-content:space-between;align-items:center}
  .brand{font-weight:800;font-size:19px}
  .btn{background:var(--ink);color:#fff;border:0;border-radius:999px;padding:10px 20px;font-size:13px;font-weight:600;cursor:pointer}
  .hero{padding:56px 0 36px;display:grid;grid-template-columns:1.1fr .9fr;gap:28px;align-items:center}
  h1{font-size:clamp(34px,5vw,52px);line-height:1.06;letter-spacing:-.03em;margin-bottom:14px}
  .info-box{background:#1c1917;color:#fff;border-radius:24px;padding:28px;display:grid;gap:12px}
  .tabs{display:flex;gap:8px;margin:20px 0;flex-wrap:wrap}
  .tab{padding:7px 16px;border-radius:999px;border:1px solid var(--border);background:#fff;cursor:pointer;font-size:13px}
  .tab.active{background:var(--accent);color:#fff;border-color:var(--accent)}
  .menu{display:grid;grid-template-columns:repeat(auto-fill,minmax(290px,1fr));gap:14px}
  .row{background:#fff;border:1px solid var(--border);border-radius:18px;padding:18px;display:flex;justify-content:space-between;gap:12px}
  .price{font-weight:800;color:var(--accent);white-space:nowrap}
  form{background:#fff;border:1px solid var(--border);border-radius:24px;padding:24px;margin:40px 0;display:grid;grid-template-columns:1fr 1fr;gap:12px;max-width:680px}
  input,select{padding:11px 14px;border-radius:12px;border:1px solid var(--border);font:inherit;font-size:14px}
  @media(max-width:720px){.hero,form{grid-template-columns:1fr}}
</style>
</head>
<body>
<header><div class="wrap"><nav><div class="brand">Kala Ghoda Brew House</div><button class="btn" onclick="document.getElementById('book').scrollIntoView({behavior:'smooth'})">Reserve Table</button></nav></div></header>
<main class="wrap">
  <section class="hero">
    <div>
      <h1>Specialty coffee &amp; sourdough bakes in South Mumbai.</h1>
      <p style="color:var(--muted);margin-bottom:20px">Small-batch Chikmagalur roasts, house-made cardamom cold brew, and warm Irani-style brun maska every morning from 7:30 AM.</p>
      <button class="btn" onclick="document.getElementById('menuSec').scrollIntoView({behavior:'smooth'})">Explore Menu</button>
    </div>
    <div class="info-box">
      <div style="font-size:12px;color:#a8a29e">OPEN DAILY · IST</div>
      <div style="font-size:34px;font-weight:800">7:30 – 22:30</div>
      <div style="font-size:14px;color:#d6d3d1">Rope Walk Lane, Kala Ghoda, Fort, Mumbai 400001</div>
    </div>
  </section>
  <section id="menuSec">
    <h2 style="font-size:26px">Café Menu</h2>
    <div class="tabs" id="mTabs"></div>
    <div class="menu" id="mGrid"></div>
  </section>
  <form id="book">
    <div style="grid-column:1/-1"><h2 style="font-size:22px">Book a Table</h2></div>
    <input required placeholder="Guest name" />
    <select><option>2 Guests</option><option>4 Guests</option><option>6 Guests</option></select>
    <input required type="date" />
    <input required type="time" value="18:30" />
    <div style="grid-column:1/-1;display:flex;align-items:center;gap:12px">
      <button class="btn" type="submit">Confirm Reservation</button>
      <span id="bookOk" style="display:none;color:#059669;font-size:13px;font-weight:600">Table held! See you soon.</span>
    </div>
  </form>
</main>
<script>
const MENU=[
  {name:'Madras Filter Tonic',cat:'Coffee',price:240,desc:'Strong decoction layered over citrus tonic & ice.'},
  {name:'Cardamom Cold Brew',cat:'Coffee',price:260,desc:'18-hour steep infused with cracked green elaichi.'},
  {name:'Brun Maska & Jam',cat:'Bakery',price:180,desc:'Crusty warm bun slathered with cultured white butter.'},
  {name:'Saffron Croissant',cat:'Bakery',price:270,desc:'Flaky laminated pastry filled with kesar custard.'},
  {name:'Masala Cheese Toast',cat:'Plates',price:320,desc:'Sourdough topped with Amul cheddar, green chilli & coriander.'},
  {name:'Avocado Poha Bowl',cat:'Plates',price:390,desc:'Light Indori poha topped with roasted peanuts & fresh lime.'}
];
let c='All';
function draw(){
  const t=document.getElementById('mTabs');t.innerHTML='';
  ['All','Coffee','Bakery','Plates'].forEach(k=>{
    const b=document.createElement('button');b.className='tab'+(c===k?' active':'');b.textContent=k;
    b.onclick=()=>{c=k;draw();};t.appendChild(b);
  });
  const g=document.getElementById('mGrid');g.innerHTML='';
  MENU.filter(i=>c==='All'||i.cat===c).forEach(i=>{
    const r=document.createElement('div');r.className='row';
    r.innerHTML='<div><strong>'+i.name+'</strong><div style="font-size:13px;color:var(--muted)">'+i.desc+'</div></div><div class="price">₹'+i.price+'</div>';
    g.appendChild(r);
  });
}
document.getElementById('book').onsubmit=(e)=>{e.preventDefault();document.getElementById('bookOk').style.display='inline';e.target.reset();};
draw();
</script>
</body>
</html>`;

const KOCHI_HOMESTAY_HTML = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>Backwater House — Fort Kochi Homestay</title>
<style>
  :root{--bg:#f2f8f6;--ink:#0f241f;--muted:#527069;--card:#fff;--accent:#0d9488;--border:rgba(15,36,31,.09)}
  *{box-sizing:border-box;margin:0;padding:0}
  body{font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;background:var(--bg);color:var(--ink);line-height:1.6}
  .wrap{max-width:1040px;margin:0 auto;padding:0 20px}
  header{padding:18px 0;border-bottom:1px solid var(--border)}
  nav{display:flex;justify-content:space-between;align-items:center}
  .brand{font-weight:800;font-size:18px}
  .btn{background:var(--ink);color:#fff;border:0;border-radius:999px;padding:10px 20px;font-size:13px;font-weight:600;cursor:pointer}
  .hero{padding:56px 0 40px;max-width:740px}
  h1{font-size:clamp(34px,5vw,52px);line-height:1.06;letter-spacing:-.03em;margin-bottom:14px}
  .rooms{display:grid;grid-template-columns:repeat(auto-fill,minmax(290px,1fr));gap:18px;margin-bottom:36px}
  .card{background:#fff;border:1px solid var(--border);border-radius:22px;padding:24px;display:flex;flex-direction:column;gap:10px}
  .rate{font-size:24px;font-weight:800;color:var(--accent)}
  .calc{background:#0f241f;color:#fff;border-radius:24px;padding:26px;display:flex;flex-wrap:wrap;gap:18px;align-items:center;justify-content:space-between;margin-bottom:44px}
  select,input{padding:10px 14px;border-radius:12px;border:1px solid rgba(255,255,255,.2);background:rgba(255,255,255,.1);color:#fff;font:inherit;font-size:14px}
  option{color:#0f172a}
</style>
</head>
<body>
<header><div class="wrap"><nav><div class="brand">Backwater House</div><button class="btn" onclick="document.getElementById('est').scrollIntoView({behavior:'smooth'})">Check Tariff</button></nav></div></header>
<main class="wrap">
  <section class="hero">
    <h1>Slow mornings beneath coconut palms in Fort Kochi.</h1>
    <p style="color:var(--muted);font-size:17px">A restored 1920s courtyard home with four breezy suites, home-cooked Malabar breakfasts, and private shikara boat rides.</p>
  </section>
  <section class="rooms">
    <div class="card"><h3>Veranda Courtyard Suite</h3><p style="font-size:14px;color:var(--muted)">King bed, antique teak desk, open garden sit-out, breakfast included.</p><div class="rate">₹4,800 <span style="font-size:13px;font-weight:500;color:var(--muted)">/ night</span></div></div>
    <div class="card"><h3>Palm Canopy Loft</h3><p style="font-size:14px;color:var(--muted)">Top-floor breeze, reading hammock, copper soaking tub, sunset terrace.</p><div class="rate">₹6,200 <span style="font-size:13px;font-weight:500;color:var(--muted)">/ night</span></div></div>
    <div class="card"><h3>Spice Garden Cottage</h3><p style="font-size:14px;color:var(--muted)">Private entry, ideal for families up to 4, home-cooked Kerala dinner option.</p><div class="rate">₹7,500 <span style="font-size:13px;font-weight:500;color:var(--muted)">/ night</span></div></div>
  </section>
  <section id="est" class="calc">
    <div>
      <div style="font-size:12px;color:#99f6e4;margin-bottom:4px">INSTANT STAY ESTIMATE</div>
      <div id="total" style="font-size:32px;font-weight:800">₹9,600</div>
      <div style="font-size:12px;color:#cbd5e1">Includes Malabar breakfast &amp; taxes</div>
    </div>
    <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center">
      <select id="room"><option value="4800">Courtyard Suite</option><option value="6200">Canopy Loft</option><option value="7500">Garden Cottage</option></select>
      <input id="nights" type="number" min="1" max="21" value="2" style="width:90px" />
      <span style="font-size:13px;color:#cbd5e1">nights</span>
    </div>
  </section>
</main>
<script>
const r=document.getElementById('room'),n=document.getElementById('nights'),t=document.getElementById('total');
function calc(){const v=Number(r.value)*Math.max(1,Number(n.value)||1);t.textContent='₹'+v.toLocaleString('en-IN');}
r.onchange=calc;n.oninput=calc;
</script>
</body>
</html>`;

export const WEBSITE_TEMPLATES: WebsiteTemplate[] = [
  {
    id: "jaipur-spice-chai",
    name: "Jaipur Spice & Chai Brand",
    category: "Retail",
    badge: "D2C · Jaipur",
    description:
      "Warm editorial storefront with category filters, interactive ₹ INR sample bag, brand story, and wholesale inquiry form.",
    stylePreset: "heritage",
    initialPrompt: "Load website template: Hawa Mahal Chai & Spice Co. (D2C storefront in ₹ INR).",
    summary: "Loaded responsive Jaipur spice & chai storefront with live bag total and inquiry form.",
    html: JAIPUR_CHAI_HTML,
  },
  {
    id: "bengaluru-design-studio",
    name: "Bengaluru Design Studio",
    category: "Portfolio",
    badge: "Portfolio · Bengaluru",
    description:
      "Clean bento portfolio with filterable case studies, high-contrast studio metrics strip, and project inquiry form.",
    stylePreset: "modern",
    initialPrompt: "Load website template: Kora Studio (brand & product design portfolio).",
    summary: "Loaded responsive Bengaluru design studio portfolio with case study filters.",
    html: DESIGN_STUDIO_HTML,
  },
  {
    id: "mumbai-cafe-roastery",
    name: "Mumbai Café & Roastery",
    category: "Food",
    badge: "Food & Dining · Mumbai",
    description:
      "Filterable café menu in ₹ INR, IST hours card, and working table reservation form for South Mumbai roastery.",
    stylePreset: "editorial",
    initialPrompt: "Load website template: Kala Ghoda Brew House (café menu & table booking).",
    summary: "Loaded responsive Mumbai café website with interactive menu and reservation form.",
    html: MUMBAI_CAFE_HTML,
  },
  {
    id: "kochi-homestay-retreat",
    name: "Kochi Homestay & Retreat",
    category: "Hospitality",
    badge: "Hospitality · Kerala",
    description:
      "Calm courtyard homestay showcasing suites, amenities, and an instant ₹ INR stay tariff calculator.",
    stylePreset: "minimal",
    initialPrompt: "Load website template: Backwater House Fort Kochi (homestay & tariff estimator).",
    summary: "Loaded responsive Fort Kochi homestay website with live tariff estimator.",
    html: KOCHI_HOMESTAY_HTML,
  },
];
