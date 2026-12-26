// Self-contained, interactive single-file HTML templates for Regional News Feed, Expense Splitter, and Hindi–English Flashcards.

export const REGIONAL_NEWS_FEED_HTML = `<!doctype html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>Bharat Pulse — Regional News Feed</title>
<link rel="preconnect" href="https://fonts.googleapis.com" />
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
<link href="https://fonts.googleapis.com/css2?family=Noto+Sans+Bengali:wght@400;600&family=Noto+Sans+Devanagari:wght@400;600&family=Noto+Sans+Tamil:wght@400;600&family=Playfair+Display:wght@600;700&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap" rel="stylesheet" />
<style>
  :root { --paper:#fbfaf7; --card:#ffffff; --ink:#171717; --muted:#57534e; --line:#e7e5e4; --accent:#9a3412; --soft:#fff7ed; }
  * { box-sizing:border-box; }
  body { margin:0; font-family:'Plus Jakarta Sans','Noto Sans Devanagari','Noto Sans Bengali','Noto Sans Tamil',system-ui,sans-serif; background:var(--paper); color:var(--ink); line-height:1.55; }
  header { border-bottom:1px solid var(--line); background:#fff; position:sticky; top:0; z-index:10; }
  .h-inner { max-width:1040px; margin:0 auto; padding:14px 18px; display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:12px; }
  .brand { font-family:'Playfair Display',serif; font-size:24px; font-weight:700; letter-spacing:-0.01em; margin:0; }
  .brand span { color:var(--accent); }
  .langs { display:flex; gap:6px; flex-wrap:wrap; }
  .lang-btn { height:32px; padding:0 11px; border-radius:999px; border:1px solid var(--line); background:#fff; color:var(--muted); font:inherit; font-size:12px; font-weight:600; cursor:pointer; }
  .lang-btn.active { background:var(--ink); border-color:var(--ink); color:#fff; }
  .wrap { max-width:1040px; margin:0 auto; padding:20px 18px 48px; }
  .notice { font-size:12px; color:#7c2d12; background:var(--soft); border:1px solid #fed7aa; padding:8px 12px; border-radius:10px; margin-bottom:16px; display:flex; justify-content:space-between; align-items:center; gap:12px; flex-wrap:wrap; }
  .controls { display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:12px; margin-bottom:18px; }
  .cats { display:flex; flex-wrap:wrap; gap:6px; }
  .cat { height:32px; padding:0 12px; border-radius:8px; border:1px solid var(--line); background:#fff; color:#44403c; font:inherit; font-size:12px; font-weight:600; cursor:pointer; }
  .cat.active { background:var(--accent); border-color:var(--accent); color:#fff; }
  .search { height:34px; min-width:210px; border:1px solid var(--line); border-radius:8px; padding:0 12px; font:inherit; font-size:13px; background:#fff; }
  .grid { display:grid; grid-template-columns:repeat(auto-fill, minmax(290px, 1fr)); gap:16px; }
  .story { background:var(--card); border:1px solid var(--line); border-radius:14px; padding:18px; display:flex; flex-direction:column; justify-content:space-between; gap:12px; cursor:pointer; transition:border-color 0.15s; }
  .story:hover { border-color:#a8a29e; }
  .meta { display:flex; justify-content:space-between; align-items:center; font-size:11px; color:var(--muted); font-weight:600; text-transform:uppercase; letter-spacing:0.04em; }
  .story h2 { margin:8px 0 6px; font-family:'Playfair Display','Noto Sans Devanagari','Noto Sans Bengali','Noto Sans Tamil',serif; font-size:19px; line-height:1.3; }
  .story p { margin:0; font-size:13px; color:#44403c; }
  .foot { display:flex; justify-content:space-between; align-items:center; padding-top:10px; border-top:1px solid #f5f5f4; font-size:12px; color:var(--muted); }
  .save-btn { border:1px solid var(--line); background:#fff; border-radius:7px; padding:4px 9px; font-size:11px; font-weight:600; cursor:pointer; color:#44403c; }
  .save-btn.saved { background:var(--soft); border-color:#fdba74; color:var(--accent); }
  .modal-bg { position:fixed; inset:0; background:rgba(15,23,42,0.55); display:none; align-items:center; justify-content:center; padding:16px; z-index:40; }
  .modal-bg.open { display:flex; }
  .modal { background:#fff; border-radius:16px; max-width:600px; width:100%; padding:26px; max-height:86vh; overflow:auto; }
  .modal h2 { font-family:'Playfair Display','Noto Sans Devanagari','Noto Sans Bengali','Noto Sans Tamil',serif; margin:6px 0 12px; font-size:24px; line-height:1.25; }
  .modal p { font-size:15px; line-height:1.7; color:#292524; }
  .close-btn { height:34px; padding:0 14px; border-radius:8px; border:1px solid var(--line); background:#fff; cursor:pointer; font-weight:600; font-size:12px; }
</style>
</head>
<body>
<header>
  <div class="h-inner">
    <h1 class="brand">Bharat<span>Pulse</span></h1>
    <div class="langs" id="langTabs">
      <button class="lang-btn active" data-lang="en">English</button>
      <button class="lang-btn" data-lang="hi">हिन्दी</button>
      <button class="lang-btn" data-lang="bn">বাংলা</button>
      <button class="lang-btn" data-lang="ta">தமிழ்</button>
    </div>
  </div>
</header>

<div class="wrap">
  <div class="notice">
    <span><strong>Sample regional edition:</strong> Filter headlines by language, category, or bookmark stories to read offline.</span>
    <span id="savedCount" style="font-weight:700">Saved: 0</span>
  </div>

  <div class="controls">
    <div class="cats" id="catTabs">
      <button class="cat active" data-cat="All">All</button>
      <button class="cat" data-cat="India">India</button>
      <button class="cat" data-cat="Business">Business</button>
      <button class="cat" data-cat="Tech">Tech</button>
      <button class="cat" data-cat="Sports">Sports</button>
      <button class="cat" data-cat="Saved">Bookmarks</button>
    </div>
    <input id="search" class="search" type="search" placeholder="Search headlines or city..." />
  </div>

  <main class="grid" id="feed"></main>
</div>

<div class="modal-bg" id="readerModal">
  <div class="modal">
    <div class="meta"><span id="mCat"></span><span id="mCity"></span></div>
    <h2 id="mTitle"></h2>
    <p id="mBody"></p>
    <div style="display:flex;justify-content:flex-end;margin-top:18px">
      <button class="close-btn" id="closeModal">Close article</button>
    </div>
  </div>
</div>

<script>
  const STORIES = [
    {
      id: "s1", cat: "Tech", city: "Bengaluru", time: "25m ago",
      en: { t: "Digital Public Infrastructure expands to rural cooperative banks", s: "Over 400 district banks gain instant UPI and vernacular voice-assisted banking support.", b: "A nationwide upgrade to India's Digital Public Infrastructure is bringing instant UPI payments, multilingual voice assistance, and simplified KYC verification to rural cooperative banks across 14 states. Small shopkeepers and dairy cooperatives report faster settlements and lower bookkeeping errors." },
      hi: { t: "ग्रामीण सहकारी बैंकों में पहुँचा डिजिटल पब्लिक इन्फ्रास्ट्रक्चर", s: "400 से अधिक जिला बैंकों को तत्काल UPI और स्थानीय भाषा में वॉइस बैंकिंग की सुविधा मिली।", b: "देशव्यापी अपग्रेड के तहत 14 राज्यों के ग्रामीण सहकारी बैंकों में तत्काल UPI भुगतान, बहुभाषी वॉइस सहायता और सरल KYC सुविधा शुरू की गई है। इससे छोटे व्यापारियों और डेयरी समितियों को तेज़ भुगतान निपटान मिल रहा है।" },
      bn: { t: "গ্রামীণ সমবায় ব্যাঙ্কে সম্প্রসারিত হলো ডিজিটাল পেমেন্ট ব্যবস্থা", s: "৪০০-র বেশি জেলা ব্যাঙ্ক এখন তাৎক্ষণিক UPI এবং বাংলা ভয়েস সহায়তা পাবে।", b: "দেশজুড়ে এই উদ্যোগের ফলে ১৪টি রাজ্যের গ্রামীণ সমবায় ব্যাঙ্কে দ্রুত UPI লেনদেন এবং মাতৃভাষায় ভয়েস ব্যাঙ্কিং চালু হচ্ছে। ছোট ব্যবসায়ী ও কৃষি সমিতিগুলি এতে সরাসরি উপকৃত হচ্ছেন।" },
      ta: { t: "கிராமப்புற கூட்டுறவு வங்கிகளில் விரிவடையும் டிஜிட்டல் வங்கி சேவை", s: "400-க்கும் மேற்பட்ட மாவட்ட வங்கிகளில் உடனடி UPI மற்றும் தமிழ் குரல் உதவி தொடக்கம்.", b: "14 மாநிலங்களில் உள்ள கிராமப்புற கூட்டுறவு வங்கிகளுக்கு உடனடி UPI கட்டணம் மற்றும் உள்ளூர் மொழி குரல் உதவி அறிமுகப்படுத்தப்பட்டுள்ளது. இதனால் சிறு வணிகர்கள் விரைவான பணப்பரிவர்த்தனையைப் பெறுகின்றனர்." }
    },
    {
      id: "s2", cat: "India", city: "Jaipur", time: "1h ago",
      en: { t: "Solar rooftop adoption surges across Tier-2 cities in Rajasthan", s: "Residential installations double year-on-year as net-metering timelines drop under 15 days.", b: "Homeowners in Jaipur, Jodhpur, and Udaipur are rapidly switching to rooftop solar panels, lowering summer electricity bills by up to 65%. State utilities introduced a single-window approval portal that cut installation waiting times dramatically." },
      hi: { t: "राजस्थान के टियर-2 शहरों में रूफटॉप सोलर अपनाने में तेज़ी", s: "नेट-मीटरिंग प्रक्रिया 15 दिन से कम होने से घरेलू सोलर कनेक्शन दोगुने हुए।", b: "जयपुर, जोधपुर और उदयपुर में परिवार तेजी से रूफटॉप सोलर पैनल लगवा रहे हैं, जिससे गर्मियों का बिजली बिल 65% तक कम हो रहा है। सिंगल-विंडो पोर्टल से मंजूरी का समय काफी घट गया है।" },
      bn: { t: "রাজস্থানের শহরগুলিতে দ্রুত বাড়ছে ছাদে সৌরবিদ্যুৎ ব্যবহার", s: "নেট-মিটারিং অনুমোদনের সময় কমায় এক বছরে সংযোগ দ্বিগুণ হয়েছে।", b: "জয়পুর, যোধপুর ও উদয়পুরের পরিবারগুলি সৌরবিদ্যুৎ প্যানেল বসিয়ে গ্রীষ্মের বিদ্যুৎ বিল ৬৫% পর্যন্ত কমাচ্ছে। সহজ অনলাইন অনুমোদন প্রক্রিয়া এতে গতি এনেছে।" },
      ta: { t: "ராஜஸ்தான் நகரங்களில் கூரை சூரிய மின்சாரம் பயன்பாடு அதிகரிப்பு", s: "நெட்-மீட்டரிங் அனுமதி விரைவானதால் வீட்டு இணைப்புகள் இருமடங்காகின.", b: "ஜெய்ப்பூர், ஜோத்பூர் மற்றும் உதய்பூர் நகரங்களில் வீட்டு மின் கட்டணத்தை 65% வரை குறைக்க சூரிய மின்சாரத் திட்டங்களை மக்கள் வேகமாக ஏற்றுக்கொள்கின்றனர்." }
    },
    {
      id: "s3", cat: "Business", city: "Mumbai", time: "2h ago",
      en: { t: "Regional D2C food brands drive festive e-commerce growth", s: "Authentic millets, pickles, and regional teas see 3x order volume outside metro hubs.", b: "Direct-to-consumer brands from Kerala, Assam, and Gujarat are seeing strong repeat orders from Tier-3 towns. Vernacular storefronts and Cash-on-Delivery plus UPI checkouts helped double customer conversion rates." },
      hi: { t: "क्षेत्रीय D2C फूड ब्रांड्स ने बढ़ाई फेस्टिव ई-कॉमर्स रफ़्तार", s: "मिलेट्स, अचार और स्थानीय चाय के ऑर्डर छोटे शहरों में तीन गुना बढ़े।", b: "केरल, असम और गुजरात के ब्रांड्स को टियर-3 शहरों से शानदार रिपीट ऑर्डर मिल रहे हैं। स्थानीय भाषा में वेबसाइट और आसान UPI चेकआउट ने ग्राहकों का भरोसा बढ़ाया है।" },
      bn: { t: "আঞ্চলিক খাদ্য ব্র্যান্ডগুলির হাত ধরে বাড়ছে অনলাইন কেনাকাটা", s: "মিলেট, আচার ও স্থানীয় চায়ের অর্ডার ছোট শহরগুলিতে তিনগুণ বেড়েছে।", b: "কেরল, আসাম ও গুজরাটের উদ্যোগগুলি এখন মফস্বল শহর থেকে নিয়মিত অর্ডার পাচ্ছে। বাংলা ও অন্যান্য আঞ্চলিক ভাষায় ওয়েবসাইট গ্রাহকদের কেনাকাটা সহজ করেছে।" },
      ta: { t: "பிராந்திய உணவு பிராண்டுகளால் ஆன்லைன் விற்பனை உயர்வு", s: "சிறுதானியங்கள் மற்றும் உள்ளூர் தேநீர் ஆர்டர்கள் மூன்று மடங்கு அதிகரிப்பு.", b: "கேரளா, அசாம் மற்றும் குஜராத் பிராண்டுகளுக்கு சிறு நகரங்களில் நல்ல வரவேற்பு கிடைத்து வருகிறது. தாய்மொழி இணையதளங்கள் விற்பனையை இரட்டிப்பாக்கியுள்ளன." }
    },
    {
      id: "s4", cat: "Sports", city: "Chennai", time: "3h ago",
      en: { t: "Youth chess academies report record weekend tournament turnouts", s: "Over 1,200 school players participate across district rapid chess events this month.", b: "Inspired by India's growing list of grandmasters, local chess clubs across Tamil Nadu, Maharashtra, and Telangana have launched affordable weekend mentorship camps for students aged 7 to 16." },
      hi: { t: "युवा शतरंज अकादमियों में सप्ताहांत टूर्नामेंट में रिकॉर्ड भागीदारी", s: "इस महीने जिला रैपिड शतरंज आयोजनों में 1,200 से अधिक स्कूली छात्रों ने हिस्सा लिया।", b: "भारत के युवा ग्रैंडमास्टर्स से प्रेरित होकर तमिलनाडु, महाराष्ट्र और तेलंगाना के क्लबों ने छात्रों के लिए किफायती शतरंज प्रशिक्षण शिविर शुरू किए हैं।" },
      bn: { t: "তরুণ দাবা অ্যাকাডেমিগুলিতে রেকর্ড সংখ্যক ছাত্রছাত্রীর অংশগ্রহণ", s: "এই মাসে জেলা পর্যায়ের র‍্যাপিড দাবায় ১,২০০-র বেশি পড়ুয়া খেলেছে।", b: "ভারতের তরুণ গ্র্যান্ডমাস্টারদের সাফল্যে অনুপ্রাণিত হয়ে বিভিন্ন রাজ্যে স্কুল পড়ুয়াদের জন্য সাপ্তাহিক দাবা প্রশিক্ষণ শিবির চালু হয়েছে।" },
      ta: { t: "இளம் சதுரங்க அகடமிகளில் வார இறுதிப் போட்டிகளில் சாதனை பங்கேற்பு", s: "மாவட்ட அளவிலான போட்டிகளில் 1,200-க்கும் மேற்பட்ட மாணவர்கள் பங்கேற்றனர்.", b: "இந்திய கிராண்ட்மாஸ்டர்களின் வெற்றியால் ஊக்கம் பெற்று, தமிழ்நாடு, மகாராஷ்டிரா மற்றும் தெலுங்கானாவில் மாணவர்களுக்கான சிறப்பு பயிற்சி முகாம்கள் தொடங்கப்பட்டுள்ளன." }
    }
  ];

  let lang = "en", cat = "All", query = "";
  let saved = new Set();
  try {
    const raw = localStorage.getItem("bharat_pulse_saved");
    if (raw) saved = new Set(JSON.parse(raw));
  } catch (e) {}

  function persistSaved() {
    try { localStorage.setItem("bharat_pulse_saved", JSON.stringify(Array.from(saved))); } catch (e) {}
  }

  function render() {
    document.getElementById("savedCount").textContent = "Saved: " + saved.size;
    const q = query.trim().toLowerCase();
    const list = STORIES.filter((st) => {
      if (cat === "Saved" && !saved.has(st.id)) return false;
      if (cat !== "All" && cat !== "Saved" && st.cat !== cat) return false;
      const loc = st[lang];
      if (!q) return true;
      return (loc.t + " " + loc.s + " " + st.city + " " + st.cat).toLowerCase().includes(q);
    });

    const feed = document.getElementById("feed");
    if (!list.length) {
      feed.innerHTML = '<div style="grid-column:1/-1;text-align:center;padding:40px;color:#78716c;background:#fff;border:1px solid #e7e5e4;border-radius:14px;">No matching stories found.</div>';
      return;
    }

    feed.innerHTML = "";
    list.forEach((st) => {
      const loc = st[lang];
      const isSaved = saved.has(st.id);
      const card = document.createElement("article");
      card.className = "story";
      card.innerHTML =
        '<div><div class="meta"><span>' + st.cat + '</span><span>' + st.city + ' · ' + st.time + '</span></div>' +
        '<h2>' + loc.t + '</h2><p>' + loc.s + '</p></div>' +
        '<div class="foot"><span>Read full story &rarr;</span>' +
        '<button type="button" class="save-btn ' + (isSaved ? "saved" : "") + '">' + (isSaved ? "Bookmarked" : "Save") + '</button></div>';

      card.querySelector(".save-btn").addEventListener("click", (e) => {
        e.stopPropagation();
        if (saved.has(st.id)) saved.delete(st.id); else saved.add(st.id);
        persistSaved();
        render();
      });

      card.addEventListener("click", () => {
        document.getElementById("mCat").textContent = st.cat;
        document.getElementById("mCity").textContent = st.city + " · " + st.time;
        document.getElementById("mTitle").textContent = loc.t;
        document.getElementById("mBody").textContent = loc.b;
        document.getElementById("readerModal").classList.add("open");
      });

      feed.appendChild(card);
    });
  }

  document.querySelectorAll("#langTabs .lang-btn").forEach((b) => {
    b.addEventListener("click", () => {
      document.querySelectorAll("#langTabs .lang-btn").forEach((x) => x.classList.remove("active"));
      b.classList.add("active");
      lang = b.dataset.lang;
      render();
    });
  });

  document.querySelectorAll("#catTabs .cat").forEach((b) => {
    b.addEventListener("click", () => {
      document.querySelectorAll("#catTabs .cat").forEach((x) => x.classList.remove("active"));
      b.classList.add("active");
      cat = b.dataset.cat;
      render();
    });
  });

  document.getElementById("search").addEventListener("input", (e) => {
    query = e.target.value;
    render();
  });

  document.getElementById("closeModal").addEventListener("click", () => {
    document.getElementById("readerModal").classList.remove("open");
  });
  document.getElementById("readerModal").addEventListener("click", (e) => {
    if (e.target.id === "readerModal") e.target.classList.remove("open");
  });

  render();
</script>
</body>
</html>`;

export const EXPENSE_SPLITTER_HTML = `<!doctype html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>Group Expense Splitter (INR)</title>
<link rel="preconnect" href="https://fonts.googleapis.com" />
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
<link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap" rel="stylesheet" />
<style>
  * { box-sizing:border-box; }
  body { margin:0; font-family:'Plus Jakarta Sans',system-ui,sans-serif; background:#f8fafc; color:#0f172a; }
  .wrap { max-width:940px; margin:0 auto; padding:28px 18px 48px; }
  h1 { margin:0; font-size:24px; letter-spacing:-0.02em; }
  .sub { margin:4px 0 22px; font-size:13px; color:#64748b; }
  .grid { display:grid; grid-template-columns:1fr 1fr; gap:18px; }
  @media (max-width:740px){ .grid{grid-template-columns:1fr;} }
  .card { background:#fff; border:1px solid #e2e8f0; border-radius:16px; padding:18px; }
  .card h2 { margin:0 0 12px; font-size:14px; font-weight:700; }
  .row { display:flex; gap:8px; margin-bottom:10px; }
  input, select { height:38px; border:1px solid #cbd5e1; border-radius:9px; padding:0 10px; font:inherit; font-size:13px; flex:1; background:#fff; color:#0f172a; }
  .btn { height:38px; padding:0 14px; border-radius:9px; border:none; background:#0f766e; color:#fff; font:inherit; font-size:13px; font-weight:600; cursor:pointer; }
  .btn-ghost { background:#f1f5f9; color:#334155; }
  .chips { display:flex; flex-wrap:wrap; gap:6px; }
  .chip { display:inline-flex; align-items:center; gap:6px; background:#f0fdfa; border:1px solid #99f6e4; color:#115e59; padding:4px 10px; border-radius:999px; font-size:12px; font-weight:600; }
  .chip button { border:none; background:none; color:#0f766e; cursor:pointer; font-size:14px; padding:0; }
  .item { display:flex; justify-content:space-between; align-items:center; padding:9px 0; border-bottom:1px solid #f1f5f9; font-size:13px; gap:8px; }
  .item:last-child { border-bottom:none; }
  .settle { background:#f0fdfa; border:1px solid #99f6e4; border-radius:11px; padding:11px 13px; margin-bottom:8px; font-size:13px; display:flex; justify-content:space-between; align-items:center; }
  .kpi { display:flex; justify-content:space-between; background:#0f172a; color:#fff; padding:14px 16px; border-radius:12px; margin-bottom:14px; font-variant-numeric:tabular-nums; }
  .pos { color:#0f766e; font-weight:700; }
  .neg { color:#b91c1c; font-weight:700; }
</style>
</head>
<body>
<div class="wrap">
  <h1>Festival &amp; Trip Expense Splitter</h1>
  <p class="sub">Split Diwali parties, weddings, or Goa trips in ₹ INR and calculate the fewest settlements needed.</p>

  <div class="grid">
    <div style="display:flex;flex-direction:column;gap:16px">
      <section class="card">
        <h2>Participants</h2>
        <div class="row">
          <input id="pName" placeholder="Add friend's name (e.g., Kabir)" />
          <button class="btn" id="addP">Add</button>
        </div>
        <div class="chips" id="pList"></div>
      </section>

      <section class="card">
        <h2>Log Expense</h2>
        <div class="row"><input id="eDesc" placeholder="What was it for? (e.g., Sweets & diyas)" /></div>
        <div class="row">
          <select id="eWho"></select>
          <input id="eAmt" type="number" min="1" placeholder="Amount ₹" />
          <button class="btn" id="addE">Add</button>
        </div>
        <div id="eList" style="margin-top:8px"></div>
      </section>
    </div>

    <div style="display:flex;flex-direction:column;gap:16px">
      <section class="card">
        <div class="kpi">
          <div><div style="font-size:11px;color:#94a3b8">Total Group Spend</div><div id="totSpend" style="font-size:22px;font-weight:700">₹0</div></div>
          <div style="text-align:right"><div style="font-size:11px;color:#94a3b8">Per Person</div><div id="eachSpend" style="font-size:22px;font-weight:700">₹0</div></div>
        </div>
        <h2>Minimum Settlements</h2>
        <div id="settleList"></div>
        <button class="btn btn-ghost" id="resetBtn" style="width:100%;margin-top:8px">Clear all sample data</button>
      </section>

      <section class="card">
        <h2>Net Balances</h2>
        <div id="balList"></div>
      </section>
    </div>
  </div>
</div>

<script>
  let people = ["Ananya", "Rohan", "Meera", "Vikram"];
  let expenses = [
    { desc: "Diwali sweets & decor", who: "Ananya", amt: 3200 },
    { desc: "Dinner catering", who: "Rohan", amt: 5400 },
    { desc: "Music & lights", who: "Meera", amt: 1800 }
  ];

  const el = (id) => document.getElementById(id);
  const fmt = (n) => "₹" + Math.round(n).toLocaleString("en-IN");

  function render() {
    el("pList").innerHTML = people.map((p, i) =>
      '<span class="chip">' + p + ' <button data-i="' + i + '" title="Remove">&times;</button></span>'
    ).join("");
    el("pList").querySelectorAll("button").forEach((b) => {
      b.addEventListener("click", () => {
        if (people.length <= 2) return;
        const name = people[Number(b.dataset.i)];
        people.splice(Number(b.dataset.i), 1);
        expenses = expenses.filter((e) => e.who !== name);
        render();
      });
    });

    el("eWho").innerHTML = people.map((p) => '<option value="' + p + '">' + p + '</option>').join("");
    el("eList").innerHTML = expenses.map((e, i) =>
      '<div class="item"><div><strong>' + e.desc + '</strong><div style="font-size:11px;color:#64748b">Paid by ' + e.who + '</div></div>' +
      '<div style="display:flex;align-items:center;gap:8px"><strong style="font-variant-numeric:tabular-nums">' + fmt(e.amt) + '</strong>' +
      '<button style="border:none;background:none;color:#94a3b8;cursor:pointer;font-size:15px" data-i="' + i + '">&times;</button></div></div>'
    ).join("") || '<div style="font-size:12px;color:#94a3b8">No expenses logged yet.</div>';

    el("eList").querySelectorAll("button").forEach((b) => {
      b.addEventListener("click", () => {
        expenses.splice(Number(b.dataset.i), 1);
        render();
      });
    });

    const total = expenses.reduce((s, e) => s + e.amt, 0);
    const share = people.length ? total / people.length : 0;
    el("totSpend").textContent = fmt(total);
    el("eachSpend").textContent = fmt(share);

    const bal = {};
    people.forEach((p) => bal[p] = -share);
    expenses.forEach((e) => { if (bal[e.who] !== undefined) bal[e.who] += e.amt; });

    el("balList").innerHTML = people.map((p) => {
      const v = bal[p] || 0;
      const cls = v >= 1 ? "pos" : v <= -1 ? "neg" : "";
      const txt = v >= 1 ? "gets " + fmt(v) : v <= -1 ? "owes " + fmt(-v) : "settled";
      return '<div class="item"><span>' + p + '</span><span class="' + cls + '">' + txt + '</span></div>';
    }).join("");

    const debtors = [], creditors = [];
    Object.entries(bal).forEach(([p, v]) => {
      if (v < -0.5) debtors.push({ p, v: -v });
      else if (v > 0.5) creditors.push({ p, v });
    });
    debtors.sort((a, b) => b.v - a.v);
    creditors.sort((a, b) => b.v - a.v);

    const tx = [];
    let i = 0, j = 0;
    while (i < debtors.length && j < creditors.length) {
      const amt = Math.min(debtors[i].v, creditors[j].v);
      tx.push({ from: debtors[i].p, to: creditors[j].p, amt });
      debtors[i].v -= amt;
      creditors[j].v -= amt;
      if (debtors[i].v < 0.5) i++;
      if (creditors[j].v < 0.5) j++;
    }

    el("settleList").innerHTML = tx.length
      ? tx.map((t) => '<div class="settle"><span><strong>' + t.from + '</strong> pays <strong>' + t.to + '</strong></span><strong style="color:#0f766e">' + fmt(t.amt) + '</strong></div>').join("")
      : '<div style="font-size:13px;color:#0f766e;font-weight:600">Everyone is settled up!</div>';
  }

  el("addP").addEventListener("click", () => {
    const name = el("pName").value.trim();
    if (name && !people.includes(name)) { people.push(name); el("pName").value = ""; render(); }
  });
  el("addE").addEventListener("click", () => {
    const desc = el("eDesc").value.trim() || "Expense";
    const amt = parseFloat(el("eAmt").value);
    const who = el("eWho").value;
    if (amt > 0 && who) { expenses.push({ desc, who, amt }); el("eDesc").value = ""; el("eAmt").value = ""; render(); }
  });
  el("resetBtn").addEventListener("click", () => { expenses = []; render(); });
  render();
</script>
</body>
</html>`;

export const HINDI_FLASHCARDS_HTML = `<!doctype html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>Hindi–English Phrase Flashcards</title>
<link rel="preconnect" href="https://fonts.googleapis.com" />
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
<link href="https://fonts.googleapis.com/css2?family=Noto+Sans+Devanagari:wght@500;700&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap" rel="stylesheet" />
<style>
  * { box-sizing:border-box; }
  body { margin:0; font-family:'Plus Jakarta Sans','Noto Sans Devanagari',system-ui,sans-serif; background:#f8fafc; color:#0f172a; min-height:100vh; display:flex; flex-direction:column; align-items:center; padding:28px 18px; }
  .wrap { width:100%; max-width:560px; }
  h1 { margin:0; font-size:24px; text-align:center; letter-spacing:-0.02em; }
  .sub { margin:5px 0 20px; font-size:13px; color:#64748b; text-align:center; }
  .cats { display:flex; flex-wrap:wrap; justify-content:center; gap:6px; margin-bottom:16px; }
  .cat { height:32px; padding:0 12px; border-radius:999px; border:1px solid #cbd5e1; background:#fff; color:#334155; font:inherit; font-size:12px; font-weight:600; cursor:pointer; }
  .cat.active { background:#0f766e; border-color:#0f766e; color:#fff; }
  .prog { height:6px; background:#e2e8f0; border-radius:999px; overflow:hidden; margin-bottom:6px; }
  .bar { height:100%; background:#0f766e; transition:width 0.25s; }
  .prog-txt { display:flex; justify-content:space-between; font-size:12px; color:#64748b; margin-bottom:16px; }
  .card { background:#fff; border:1px solid #e2e8f0; border-radius:20px; min-height:240px; padding:30px 24px; display:flex; flex-direction:column; align-items:center; justify-content:center; text-align:center; cursor:pointer; box-shadow:0 8px 24px rgba(15,23,42,0.05); user-select:none; }
  .pill { font-size:11px; font-weight:700; color:#0f766e; background:#f0fdfa; padding:4px 10px; border-radius:999px; margin-bottom:14px; }
  .hi { font-family:'Noto Sans Devanagari',sans-serif; font-size:32px; font-weight:700; color:#0f172a; margin:0 0 8px; }
  .ro { font-size:16px; font-weight:600; color:#0f766e; margin:0; }
  .en { font-size:24px; font-weight:700; color:#0f172a; margin:0 0 10px; }
  .note { font-size:13px; color:#475569; max-width:420px; background:#f8fafc; border:1px solid #e2e8f0; padding:9px 12px; border-radius:10px; }
  .hint { font-size:12px; color:#94a3b8; margin-top:16px; }
  .actions { display:flex; gap:10px; margin-top:16px; justify-content:center; }
  .btn { height:40px; padding:0 16px; border-radius:10px; border:1px solid #cbd5e1; background:#fff; color:#0f172a; font:inherit; font-size:13px; font-weight:600; cursor:pointer; }
  .btn-p { background:#0f766e; border-color:#0f766e; color:#fff; }
</style>
</head>
<body>
<div class="wrap">
  <h1>Hindi–English Phrase Flashcards</h1>
  <p class="sub">Practice everyday polite Hindi with Devanagari script, Hinglish pronunciation, and cultural tips.</p>

  <div class="cats" id="cats"></div>
  <div class="prog"><div class="bar" id="bar"></div></div>
  <div class="prog-txt"><span id="counter"></span><span id="learnedTxt"></span></div>

  <div class="card" id="card"></div>

  <div class="actions">
    <button class="btn" id="prevBtn">&larr; Prev</button>
    <button class="btn btn-p" id="markBtn">Mark learned</button>
    <button class="btn" id="nextBtn">Next &rarr;</button>
  </div>
</div>

<script>
  const DECK = [
    { cat: "Greetings", hi: "नमस्ते, आप कैसे हैं?", ro: "Namaste, aap kaise hain?", en: "Hello, how are you?", note: "Uses polite 'Aap' — respectful for elders, colleagues, and new acquaintances." },
    { cat: "Greetings", hi: "आपसे मिलकर खुशी हुई", ro: "Aapse milkar khushi hui", en: "Nice to meet you", note: "Warm and courteous way to open or wrap up an introduction." },
    { cat: "Dining", hi: "कृपया पानी दे दीजिए", ro: "Kripaya paani de dijiye", en: "Please give me some water", note: "Adding 'dijiye' softens requests and sounds naturally polite." },
    { cat: "Dining", hi: "खाना बहुत स्वादिष्ट था", ro: "Khaana bahut swaadisht tha", en: "The food was delicious", note: "Great compliment for home hosts or local restaurant staff." },
    { cat: "Travel", hi: "मेट्रो स्टेशन कितनी दूर है?", ro: "Metro station kitni door hai?", en: "How far is the metro station?", note: "Helpful everyday phrase when navigating Indian cities." },
    { cat: "Workplace", hi: "क्या हम कल बात कर सकते हैं?", ro: "Kya hum kal baat kar sakte hain?", en: "Can we talk tomorrow?", note: "Professional and respectful tone for team coordination." },
    { cat: "Shopping", hi: "इसकी कीमत क्या है?", ro: "Iski keemat kya hai?", en: "What is the price of this?", note: "Direct and polite when browsing local markets or boutiques." },
    { cat: "Shopping", hi: "क्या UPI चलेगा?", ro: "Kya UPI chalega?", en: "Do you accept UPI?", note: "One of the most useful phrases across India today!" }
  ];

  let cat = "All", idx = 0, flipped = false;
  let learned = new Set();
  try {
    const raw = localStorage.getItem("hindi_deck_learned");
    if (raw) learned = new Set(JSON.parse(raw));
  } catch (e) {}

  const categories = ["All", ...new Set(DECK.map((d) => d.cat))];
  const filtered = () => cat === "All" ? DECK : DECK.filter((d) => d.cat === cat);

  function render() {
    const catsEl = document.getElementById("cats");
    catsEl.innerHTML = categories.map((c) => '<button class="cat ' + (c === cat ? "active" : "") + '" data-c="' + c + '">' + c + '</button>').join("");
    catsEl.querySelectorAll("button").forEach((b) => {
      b.addEventListener("click", () => { cat = b.dataset.c; idx = 0; flipped = false; render(); });
    });

    const list = filtered();
    if (idx >= list.length) idx = 0;
    const item = list[idx];
    const done = learned.has(item.ro);

    document.getElementById("counter").textContent = "Card " + (idx + 1) + " of " + list.length;
    document.getElementById("learnedTxt").textContent = learned.size + " / " + DECK.length + " learned";
    document.getElementById("bar").style.width = Math.round((learned.size / DECK.length) * 100) + "%";
    document.getElementById("markBtn").textContent = done ? "Unmark learned" : "Mark learned";

    const card = document.getElementById("card");
    if (!flipped) {
      card.innerHTML = '<div class="pill">' + item.cat + (done ? " · Learned" : "") + '</div>' +
        '<div class="hi">' + item.hi + '</div>' +
        '<div class="ro">' + item.ro + '</div>' +
        '<div class="hint">Click card or press Space to reveal meaning</div>';
    } else {
      card.innerHTML = '<div class="pill">' + item.cat + ' · Meaning</div>' +
        '<div class="en">' + item.en + '</div>' +
        '<div class="note">' + item.note + '</div>' +
        '<div class="hint">Click again to flip back</div>';
    }
  }

  document.getElementById("card").addEventListener("click", () => { flipped = !flipped; render(); });
  document.getElementById("prevBtn").addEventListener("click", () => { const l = filtered(); idx = (idx - 1 + l.length) % l.length; flipped = false; render(); });
  document.getElementById("nextBtn").addEventListener("click", () => { const l = filtered(); idx = (idx + 1) % l.length; flipped = false; render(); });
  document.getElementById("markBtn").addEventListener("click", () => {
    const item = filtered()[idx];
    if (learned.has(item.ro)) learned.delete(item.ro); else learned.add(item.ro);
    try { localStorage.setItem("hindi_deck_learned", JSON.stringify(Array.from(learned))); } catch (e) {}
    render();
  });
  document.addEventListener("keydown", (e) => {
    if (e.code === "Space") { e.preventDefault(); flipped = !flipped; render(); }
    if (e.key === "ArrowRight") { const l = filtered(); idx = (idx + 1) % l.length; flipped = false; render(); }
    if (e.key === "ArrowLeft") { const l = filtered(); idx = (idx - 1 + l.length) % l.length; flipped = false; render(); }
  });

  render();
</script>
</body>
</html>`;
