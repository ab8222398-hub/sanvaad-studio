// Self-contained, interactive single-file HTML templates for Indian Finance & Business apps.

export const UPI_CALCULATOR_HTML = `<!doctype html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>UPI Payment & Split Calculator</title>
<link rel="preconnect" href="https://fonts.googleapis.com" />
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
<link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap" rel="stylesheet" />
<style>
  :root {
    --bg: #f4f7f6;
    --surface: #ffffff;
    --ink: #0f172a;
    --muted: #64748b;
    --line: #e2e8f0;
    --accent: #0f766e;
    --accent-dark: #115e59;
    --accent-soft: #f0fdfa;
    --warn: #b45309;
    --warn-soft: #fffbeb;
  }
  * { box-sizing: border-box; }
  body {
    margin: 0;
    font-family: 'Plus Jakarta Sans', system-ui, -apple-system, sans-serif;
    background: var(--bg);
    color: var(--ink);
    line-height: 1.5;
  }
  .wrap { max-width: 980px; margin: 0 auto; padding: 28px 18px 48px; }
  header { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 22px; }
  h1 { margin: 0; font-size: 24px; font-weight: 700; letter-spacing: -0.02em; }
  .sub { margin: 4px 0 0; font-size: 13px; color: var(--muted); }
  .badge { font-size: 12px; font-weight: 600; color: var(--accent-dark); background: var(--accent-soft); border: 1px solid #99f6e4; padding: 5px 11px; border-radius: 999px; }
  .grid { display: grid; grid-template-columns: 1.15fr 0.85fr; gap: 18px; }
  @media (max-width: 780px) { .grid { grid-template-columns: 1fr; } }
  .card { background: var(--surface); border: 1px solid var(--line); border-radius: 16px; padding: 20px; box-shadow: 0 1px 3px rgba(15, 23, 42, 0.04); }
  .card h2 { margin: 0 0 14px; font-size: 14px; font-weight: 600; color: var(--ink); }
  .field { margin-bottom: 14px; }
  label { display: flex; justify-content: space-between; font-size: 12px; font-weight: 600; color: #334155; margin-bottom: 6px; }
  input[type="text"], input[type="number"], select {
    width: 100%; height: 40px; border: 1px solid var(--line); border-radius: 10px;
    padding: 0 12px; font: inherit; font-size: 14px; color: var(--ink); background: #fff;
  }
  input:focus, select:focus { outline: 2px solid rgba(15,118,110,0.22); border-color: var(--accent); }
  .row-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
  .chips { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 6px; }
  .chip {
    border: 1px solid var(--line); background: #f8fafc; color: #334155;
    padding: 5px 10px; border-radius: 8px; font-size: 12px; font-weight: 600; cursor: pointer;
  }
  .chip.active { background: var(--accent); border-color: var(--accent); color: #fff; }
  .toggle-row { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 10px 12px; border-radius: 10px; background: #f8fafc; border: 1px solid var(--line); font-size: 13px; margin-bottom: 12px; }
  .kpi-main { background: linear-gradient(135deg, #0f766e, #115e59); color: #fff; border-radius: 14px; padding: 18px; margin-bottom: 14px; }
  .kpi-main .lbl { font-size: 12px; opacity: 0.85; }
  .kpi-main .val { font-size: 32px; font-weight: 700; letter-spacing: -0.02em; margin-top: 2px; font-variant-numeric: tabular-nums; }
  .kpi-main .hint { font-size: 12px; opacity: 0.9; margin-top: 4px; }
  .breakdown { border-top: 1px solid var(--line); margin-top: 12px; padding-top: 10px; }
  .b-row { display: flex; justify-content: space-between; font-size: 13px; padding: 5px 0; font-variant-numeric: tabular-nums; }
  .b-row span:first-child { color: var(--muted); }
  .b-row.total { border-top: 1px dashed var(--line); margin-top: 6px; padding-top: 9px; font-weight: 700; font-size: 14px; }
  .upi-box { margin-top: 14px; border: 1px solid #99f6e4; background: var(--accent-soft); border-radius: 12px; padding: 14px; }
  .upi-head { display: flex; align-items: center; gap: 12px; margin-bottom: 10px; }
  .upi-uri { font-family: ui-monospace, SFMono-Regular, monospace; font-size: 11px; color: #134e4a; background: #fff; border: 1px solid #ccfbf1; border-radius: 8px; padding: 8px 10px; word-break: break-all; }
  .btn-row { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 10px; }
  .btn {
    flex: 1; min-width: 120px; height: 38px; border-radius: 10px; border: none;
    font: inherit; font-size: 13px; font-weight: 600; cursor: pointer;
    display: inline-flex; align-items: center; justify-content: center; gap: 6px;
  }
  .btn-primary { background: var(--accent); color: #fff; }
  .btn-primary:hover { background: var(--accent-dark); }
  .btn-outline { background: #fff; color: var(--ink); border: 1px solid var(--line); }
  .btn-outline:hover { background: #f8fafc; }
  .limit-note { margin-top: 12px; padding: 9px 11px; border-radius: 10px; background: var(--warn-soft); color: var(--warn); font-size: 12px; display: none; }
  .limit-note.show { display: block; }
  .toast { margin-top: 8px; font-size: 12px; font-weight: 600; color: var(--accent-dark); min-height: 18px; }
</style>
</head>
<body>
<div class="wrap">
  <header>
    <div>
      <h1>UPI Payment &amp; Bill Split Calculator</h1>
      <p class="sub">Calculate GST, tips, cashback, per-person shares, and generate instant UPI payment links.</p>
    </div>
    <span class="badge">INR · Zero MDR Reference</span>
  </header>

  <div class="grid">
    <section class="card">
      <h2>Bill &amp; Merchant Details</h2>
      <div class="field">
        <label><span>Base Bill Amount (₹)</span><span id="baseInWords"></span></label>
        <input id="amount" type="number" min="0" step="10" value="2450" />
        <div class="chips" id="quickAmounts">
          <button class="chip" data-val="500">₹500</button>
          <button class="chip" data-val="1200">₹1,200</button>
          <button class="chip active" data-val="2450">₹2,450</button>
          <button class="chip" data-val="5000">₹5,000</button>
          <button class="chip" data-val="12500">₹12,500</button>
        </div>
      </div>

      <div class="row-2">
        <div class="field">
          <label for="gst">GST Rate (%)</label>
          <select id="gst">
            <option value="0">0% (Exempt)</option>
            <option value="5" selected>5% (Restaurants)</option>
            <option value="12">12% (Standard)</option>
            <option value="18">18% (Services / Tech)</option>
            <option value="28">28% (Luxury)</option>
          </select>
        </div>
        <div class="field">
          <label for="tip">Tip / Service Charge (%)</label>
          <select id="tip">
            <option value="0">No tip (0%)</option>
            <option value="5" selected>5%</option>
            <option value="10">10%</option>
            <option value="15">15%</option>
          </select>
        </div>
      </div>

      <div class="row-2">
        <div class="field">
          <label for="people">Split Between People</label>
          <input id="people" type="number" min="1" max="50" value="4" />
        </div>
        <div class="field">
          <label for="cashback">Expected Cashback (%)</label>
          <input id="cashback" type="number" min="0" max="50" step="0.5" value="1" />
        </div>
      </div>

      <div class="toggle-row">
        <span>Round each person's share up to nearest ₹10</span>
        <input id="roundUp" type="checkbox" checked />
      </div>

      <h2>UPI Payee Details (for payment link)</h2>
      <div class="row-2">
        <div class="field">
          <label for="vpa">UPI ID (VPA)</label>
          <input id="vpa" type="text" value="merchant@okaxis" placeholder="name@upi" />
        </div>
        <div class="field">
          <label for="payeeName">Payee Name</label>
          <input id="payeeName" type="text" value="Spice Route Cafe" />
        </div>
      </div>
      <div class="field">
        <label for="note">Payment Note</label>
        <input id="note" type="text" value="Dinner split via UPI" />
      </div>
    </section>

    <section class="card">
      <div class="kpi-main">
        <div class="lbl">Each person pays</div>
        <div class="val" id="perPerson">₹0</div>
        <div class="hint" id="splitHint">Split equally among 4 people</div>
      </div>

      <div class="breakdown">
        <div class="b-row"><span>Base Amount</span><span id="bBase">₹0</span></div>
        <div class="b-row"><span>GST</span><span id="bGst">₹0</span></div>
        <div class="b-row"><span>Tip / Service</span><span id="bTip">₹0</span></div>
        <div class="b-row total"><span>Grand Total</span><span id="bTotal">₹0</span></div>
        <div class="b-row"><span>Est. Cashback Savings</span><span id="bCashback" style="color:#0f766e">-₹0</span></div>
        <div class="b-row"><span>Effective Net Total</span><span id="bNet">₹0</span></div>
        <div class="b-row"><span>Rounded Collection Surplus</span><span id="bSurplus">₹0</span></div>
      </div>

      <div id="limitNote" class="limit-note">
        Amount exceeds the standard ₹1,00,000 daily UPI limit for general peer-to-merchant transfers. Consider splitting payments or using NEFT/IMPS.
      </div>

      <div class="upi-box">
        <div class="upi-head">
          <svg width="56" height="56" viewBox="0 0 56 56" aria-hidden="true">
            <rect width="56" height="56" rx="8" fill="#0f766e" />
            <rect x="6" y="6" width="16" height="16" rx="2" fill="#fff" />
            <rect x="10" y="10" width="8" height="8" rx="1" fill="#0f766e" />
            <rect x="34" y="6" width="16" height="16" rx="2" fill="#fff" />
            <rect x="38" y="10" width="8" height="8" rx="1" fill="#0f766e" />
            <rect x="6" y="34" width="16" height="16" rx="2" fill="#fff" />
            <rect x="10" y="38" width="8" height="8" rx="1" fill="#0f766e" />
            <rect x="28" y="28" width="6" height="6" fill="#fff" />
            <rect x="38" y="28" width="6" height="6" fill="#fff" />
            <rect x="28" y="38" width="6" height="6" fill="#fff" />
            <rect x="44" y="38" width="6" height="12" fill="#fff" />
            <rect x="34" y="44" width="6" height="6" fill="#fff" />
          </svg>
          <div>
            <div style="font-size:13px;font-weight:700;color:#134e4a;">Instant UPI Request URI</div>
            <div style="font-size:12px;color:#0f766e;">Copy &amp; share with your group</div>
          </div>
        </div>
        <div class="upi-uri" id="upiUri"></div>
        <div class="btn-row">
          <button type="button" class="btn btn-primary" id="copyUriBtn">Copy UPI Link</button>
          <button type="button" class="btn btn-outline" id="copySummaryBtn">Copy Summary</button>
        </div>
        <div class="toast" id="toast"></div>
      </div>
    </section>
  </div>
</div>

<script>
  const fmt = (n) => "₹" + Number(n || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 });
  const el = (id) => document.getElementById(id);

  function showMsg(msg) {
    const t = el("toast");
    t.textContent = msg;
    setTimeout(() => { if (t.textContent === msg) t.textContent = ""; }, 2400);
  }

  function safeCopy(text, label) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(() => showMsg(label)).catch(() => showMsg("Ready to select & copy"));
    } else {
      showMsg("Ready to select & copy");
    }
  }

  function update() {
    const base = Math.max(0, parseFloat(el("amount").value) || 0);
    const gstPct = parseFloat(el("gst").value) || 0;
    const tipPct = parseFloat(el("tip").value) || 0;
    const people = Math.max(1, Math.min(50, parseInt(el("people").value, 10) || 1));
    const cbPct = Math.max(0, Math.min(50, parseFloat(el("cashback").value) || 0));
    const roundUp = el("roundUp").checked;

    const gstAmt = base * (gstPct / 100);
    const tipAmt = base * (tipPct / 100);
    const total = base + gstAmt + tipAmt;
    const cashbackAmt = total * (cbPct / 100);
    const netTotal = Math.max(0, total - cashbackAmt);

    const exactShare = total / people;
    const share = roundUp ? Math.ceil(exactShare / 10) * 10 : exactShare;
    const collected = share * people;
    const surplus = Math.max(0, collected - total);

    el("perPerson").textContent = fmt(share);
    el("splitHint").textContent = people === 1 ? "Single payment" : "Split equally among " + people + " people";
    el("bBase").textContent = fmt(base);
    el("bGst").textContent = fmt(gstAmt);
    el("bTip").textContent = fmt(tipAmt);
    el("bTotal").textContent = fmt(total);
    el("bCashback").textContent = "-" + fmt(cashbackAmt);
    el("bNet").textContent = fmt(netTotal);
    el("bSurplus").textContent = fmt(surplus);
    el("baseInWords").textContent = base >= 100000 ? (base / 100000).toFixed(2) + " lakh" : "";

    el("limitNote").classList.toggle("show", total > 100000);

    const pa = encodeURIComponent((el("vpa").value || "merchant@upi").trim());
    const pn = encodeURIComponent((el("payeeName").value || "Merchant").trim());
    const tn = encodeURIComponent((el("note").value || "Bill Split").trim());
    const am = share.toFixed(2);
    const uri = "upi://pay?pa=" + pa + "&pn=" + pn + "&am=" + am + "&cu=INR&tn=" + tn;
    el("upiUri").textContent = uri;
  }

  ["amount", "gst", "tip", "people", "cashback", "roundUp", "vpa", "payeeName", "note"].forEach((id) => {
    el(id).addEventListener("input", update);
    el(id).addEventListener("change", update);
  });

  document.querySelectorAll("#quickAmounts .chip").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll("#quickAmounts .chip").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      el("amount").value = btn.dataset.val;
      update();
    });
  });

  el("copyUriBtn").addEventListener("click", () => safeCopy(el("upiUri").textContent, "UPI link copied!"));
  el("copySummaryBtn").addEventListener("click", () => {
    const summary =
      "Bill Split — " + (el("payeeName").value || "Bill") + "\\n" +
      "Total (incl. GST & tip): " + el("bTotal").textContent + "\\n" +
      "Each person (" + el("people").value + " people): " + el("perPerson").textContent + "\\n" +
      "UPI ID: " + el("vpa").value + "\\n" +
      "Pay link: " + el("upiUri").textContent;
    safeCopy(summary, "Split summary copied!");
  });

  update();
</script>
</body>
</html>`;

export const HOME_LOAN_EMI_HTML = `<!doctype html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>Home Loan EMI & Prepayment Planner</title>
<link rel="preconnect" href="https://fonts.googleapis.com" />
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
<link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap" rel="stylesheet" />
<style>
  :root { --bg:#f8fafc; --card:#fff; --ink:#0f172a; --muted:#64748b; --line:#e2e8f0; --p:#0f766e; --i:#d97706; }
  * { box-sizing:border-box; }
  body { margin:0; font-family:'Plus Jakarta Sans',system-ui,sans-serif; background:var(--bg); color:var(--ink); }
  .wrap { max-width:980px; margin:0 auto; padding:28px 18px 48px; }
  h1 { margin:0; font-size:24px; letter-spacing:-0.02em; }
  .sub { margin:4px 0 22px; font-size:13px; color:var(--muted); }
  .grid { display:grid; grid-template-columns:1.1fr 0.9fr; gap:18px; }
  @media (max-width:780px){ .grid{grid-template-columns:1fr;} }
  .card { background:var(--card); border:1px solid var(--line); border-radius:16px; padding:20px; }
  .ctrl { margin-bottom:18px; }
  .ctrl-head { display:flex; justify-content:space-between; font-size:13px; font-weight:600; margin-bottom:8px; }
  .ctrl-val { color:var(--p); font-variant-numeric:tabular-nums; }
  input[type="range"] { width:100%; accent-color:var(--p); cursor:pointer; }
  .kpi { background:#0f172a; color:#fff; border-radius:14px; padding:18px; margin-bottom:16px; }
  .kpi .lbl { font-size:12px; color:#94a3b8; }
  .kpi .big { font-size:32px; font-weight:700; margin:2px 0; font-variant-numeric:tabular-nums; }
  .stats { display:grid; grid-template-columns:1fr 1fr; gap:10px; margin-top:14px; }
  .stat { background:#f8fafc; border:1px solid var(--line); border-radius:10px; padding:10px 12px; }
  .stat .s-l { font-size:11px; color:var(--muted); }
  .stat .s-v { font-size:15px; font-weight:700; margin-top:2px; font-variant-numeric:tabular-nums; }
  .chart-wrap { display:flex; align-items:center; justify-content:center; gap:20px; flex-wrap:wrap; margin-top:8px; }
  .legend { font-size:12px; display:flex; flex-direction:column; gap:8px; }
  .leg-item { display:flex; align-items:center; gap:8px; }
  .dot { width:10px; height:10px; border-radius:3px; display:inline-block; }
  .savings { margin-top:14px; padding:12px; border-radius:12px; background:#f0fdfa; border:1px solid #99f6e4; font-size:13px; color:#115e59; }
  table { width:100%; border-collapse:collapse; margin-top:16px; font-size:12px; font-variant-numeric:tabular-nums; }
  th, td { text-align:right; padding:8px 10px; border-bottom:1px solid var(--line); }
  th:first-child, td:first-child { text-align:left; }
  th { color:var(--muted); font-weight:600; background:#f8fafc; }
  .table-box { max-height:280px; overflow:auto; border:1px solid var(--line); border-radius:12px; margin-top:14px; }
</style>
</head>
<body>
<div class="wrap">
  <h1>Home Loan EMI &amp; Prepayment Planner</h1>
  <p class="sub">Plan Indian home loans in ₹ lakhs/crores with instant prepayment savings and annual schedule.</p>

  <div class="grid">
    <section class="card">
      <div class="ctrl">
        <div class="ctrl-head"><span>Loan Amount</span><span class="ctrl-val" id="lAmt">₹50.00 Lakh</span></div>
        <input id="amt" type="range" min="500000" max="30000000" step="100000" value="5000000" />
      </div>
      <div class="ctrl">
        <div class="ctrl-head"><span>Interest Rate (% p.a.)</span><span class="ctrl-val" id="lRate">8.5%</span></div>
        <input id="rate" type="range" min="6.5" max="14" step="0.1" value="8.5" />
      </div>
      <div class="ctrl">
        <div class="ctrl-head"><span>Loan Tenure</span><span class="ctrl-val" id="lTen">20 Years</span></div>
        <input id="ten" type="range" min="3" max="30" step="1" value="20" />
      </div>
      <div class="ctrl" style="margin-bottom:0">
        <div class="ctrl-head"><span>Yearly Prepayment (Optional)</span><span class="ctrl-val" id="lPre">₹1.00 Lakh / yr</span></div>
        <input id="pre" type="range" min="0" max="1000000" step="25000" value="100000" />
      </div>
      <div class="savings" id="savingsBox"></div>
    </section>

    <section class="card">
      <div class="kpi">
        <div class="lbl">Monthly EMI</div>
        <div class="big" id="emiVal">₹0</div>
        <div class="lbl" id="payoffVal"></div>
      </div>

      <div class="chart-wrap">
        <svg id="donut" width="136" height="136" viewBox="0 0 120 120"></svg>
        <div class="legend">
          <div class="leg-item"><span class="dot" style="background:var(--p)"></span><span>Principal: <strong id="legP"></strong></span></div>
          <div class="leg-item"><span class="dot" style="background:var(--i)"></span><span>Interest: <strong id="legI"></strong></span></div>
        </div>
      </div>

      <div class="stats">
        <div class="stat"><div class="s-l">Total Interest</div><div class="s-v" id="totInt">₹0</div></div>
        <div class="stat"><div class="s-l">Total Payable</div><div class="s-v" id="totPay">₹0</div></div>
      </div>
    </section>
  </div>

  <div class="card" style="margin-top:18px">
    <h2 style="margin:0;font-size:15px">Year-by-Year Amortization Schedule</h2>
    <div class="table-box">
      <table>
        <thead><tr><th>Year</th><th>Principal Paid</th><th>Interest Paid</th><th>Prepayment</th><th>Closing Balance</th></tr></thead>
        <tbody id="schedBody"></tbody>
      </table>
    </div>
  </div>
</div>

<script>
  const el = (id) => document.getElementById(id);
  const fmt = (n) => "₹" + Math.round(n).toLocaleString("en-IN");
  const fmtShort = (n) => n >= 10000000 ? "₹" + (n / 10000000).toFixed(2) + " Cr" : n >= 100000 ? "₹" + (n / 100000).toFixed(2) + " Lakh" : fmt(n);

  function simulate(P, annualRate, years, yearlyPrepay) {
    const r = annualRate / 12 / 100;
    const n = years * 12;
    const emi = r === 0 ? P / n : (P * r * Math.pow(1 + r, n)) / (Math.pow(1 + r, n) - 1);
    let bal = P, totInt = 0, months = 0;
    const rows = [];
    for (let y = 1; y <= years && bal > 1; y++) {
      let yPrin = 0, yInt = 0, yPre = 0;
      for (let m = 1; m <= 12 && bal > 1; m++) {
        const interest = bal * r;
        let principal = Math.min(bal, emi - interest);
        bal -= principal;
        yInt += interest;
        yPrin += principal;
        totInt += interest;
        months++;
      }
      if (yearlyPrepay > 0 && bal > 1) {
        yPre = Math.min(bal, yearlyPrepay);
        bal -= yPre;
      }
      rows.push({ y, yPrin, yInt, yPre, bal: Math.max(0, bal) });
    }
    return { emi, totInt, months, rows };
  }

  function renderDonut(principal, interest) {
    const tot = Math.max(1, principal + interest);
    const pFrac = principal / tot;
    const C = 2 * Math.PI * 44;
    const pLen = pFrac * C;
    el("donut").innerHTML =
      '<circle cx="60" cy="60" r="44" fill="none" stroke="#e2e8f0" stroke-width="16"/>' +
      '<circle cx="60" cy="60" r="44" fill="none" stroke="#d97706" stroke-width="16" stroke-dasharray="' + C + '" stroke-dashoffset="0" transform="rotate(-90 60 60)"/>' +
      '<circle cx="60" cy="60" r="44" fill="none" stroke="#0f766e" stroke-width="16" stroke-dasharray="' + pLen + ' ' + C + '" transform="rotate(-90 60 60)"/>' +
      '<text x="60" y="58" text-anchor="middle" font-size="13" font-weight="700" fill="#0f172a">' + Math.round(pFrac * 100) + '%</text>' +
      '<text x="60" y="72" text-anchor="middle" font-size="9" fill="#64748b">Principal</text>';
  }

  function update() {
    const P = Number(el("amt").value);
    const rate = Number(el("rate").value);
    const years = Number(el("ten").value);
    const pre = Number(el("pre").value);

    el("lAmt").textContent = fmtShort(P);
    el("lRate").textContent = rate.toFixed(1) + "%";
    el("lTen").textContent = years + " Years";
    el("lPre").textContent = pre === 0 ? "None" : fmtShort(pre) + " / yr";

    const baseSim = simulate(P, rate, years, 0);
    const preSim = simulate(P, rate, years, pre);

    el("emiVal").textContent = fmt(preSim.emi);
    el("totInt").textContent = fmtShort(preSim.totInt);
    el("totPay").textContent = fmtShort(P + preSim.totInt);
    el("legP").textContent = fmtShort(P);
    el("legI").textContent = fmtShort(preSim.totInt);

    const yrs = Math.floor(preSim.months / 12);
    const mos = preSim.months % 12;
    el("payoffVal").textContent = "Closes in " + yrs + " yr " + mos + " mo";

    const saved = Math.max(0, baseSim.totInt - preSim.totInt);
    const mosSaved = Math.max(0, baseSim.months - preSim.months);
    if (pre > 0 && saved > 0) {
      el("savingsBox").innerHTML = "<strong>Prepayment impact:</strong> You save <strong>" + fmtShort(saved) + "</strong> in interest and finish <strong>" + Math.floor(mosSaved / 12) + " yr " + (mosSaved % 12) + " mo</strong> earlier.";
    } else {
      el("savingsBox").innerHTML = "Add an optional yearly prepayment to see how much interest and tenure you can save.";
    }

    renderDonut(P, preSim.totInt);

    el("schedBody").innerHTML = preSim.rows.map((r) =>
      "<tr><td>Year " + r.y + "</td><td>" + fmt(r.yPrin) + "</td><td>" + fmt(r.yInt) + "</td><td>" + fmt(r.yPre) + "</td><td>" + fmt(r.bal) + "</td></tr>"
    ).join("");
  }

  ["amt", "rate", "ten", "pre"].forEach((id) => el(id).addEventListener("input", update));
  update();
</script>
</body>
</html>`;

export const GST_INVOICE_HTML = `<!doctype html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>GST Invoice Generator (CGST / SGST)</title>
<link rel="preconnect" href="https://fonts.googleapis.com" />
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
<link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap" rel="stylesheet" />
<style>
  * { box-sizing:border-box; }
  body { margin:0; font-family:'Plus Jakarta Sans',system-ui,sans-serif; background:#f1f5f9; color:#0f172a; }
  .toolbar { max-width:920px; margin:18px auto 12px; padding:0 16px; display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:10px; }
  .btn { height:36px; padding:0 14px; border-radius:9px; border:1px solid #cbd5e1; background:#fff; color:#0f172a; font:inherit; font-size:13px; font-weight:600; cursor:pointer; }
  .btn-p { background:#0f766e; border-color:#0f766e; color:#fff; }
  .sheet { max-width:920px; margin:0 auto 40px; background:#fff; border:1px solid #e2e8f0; border-radius:16px; padding:32px; box-shadow:0 4px 18px rgba(15,23,42,0.05); }
  .top { display:flex; justify-content:space-between; flex-wrap:wrap; gap:16px; border-bottom:2px solid #0f766e; padding-bottom:18px; }
  .title { font-size:24px; font-weight:700; color:#0f766e; margin:0; letter-spacing:-0.02em; }
  .meta { display:grid; grid-template-columns:1fr 1fr; gap:16px; margin-top:20px; }
  @media (max-width:640px){ .meta{grid-template-columns:1fr;} .sheet{padding:20px;} }
  .box { border:1px solid #e2e8f0; border-radius:10px; padding:12px; background:#f8fafc; }
  .box h3 { margin:0 0 8px; font-size:11px; text-transform:uppercase; letter-spacing:0.06em; color:#64748b; }
  input, textarea, select { width:100%; border:1px solid #cbd5e1; border-radius:7px; padding:6px 8px; font:inherit; font-size:13px; background:#fff; color:#0f172a; margin-bottom:6px; }
  table { width:100%; border-collapse:collapse; margin-top:20px; font-size:13px; }
  th { background:#f1f5f9; text-align:left; padding:9px 8px; font-size:11px; text-transform:uppercase; color:#475569; border-bottom:1px solid #cbd5e1; }
  td { padding:8px 6px; border-bottom:1px solid #e2e8f0; vertical-align:middle; }
  td input, td select { margin-bottom:0; }
  .num { text-align:right; font-variant-numeric:tabular-nums; }
  .del { border:none; background:none; color:#94a3b8; cursor:pointer; font-size:16px; }
  .del:hover { color:#dc2626; }
  .totals { margin-left:auto; max-width:340px; margin-top:20px; }
  .t-row { display:flex; justify-content:space-between; padding:6px 0; font-size:13px; font-variant-numeric:tabular-nums; }
  .t-row.grand { border-top:2px solid #0f172a; margin-top:6px; padding-top:10px; font-size:16px; font-weight:700; }
  .words { margin-top:16px; padding:10px 12px; background:#f0fdfa; border:1px solid #99f6e4; border-radius:9px; font-size:12px; color:#115e59; }
  @media print {
    body { background:#fff; }
    .toolbar, .no-print { display:none !important; }
    .sheet { border:none; box-shadow:none; margin:0; padding:12px; max-width:100%; }
    input, textarea, select { border-color:transparent !important; background:transparent !important; padding:2px 0; }
  }
</style>
</head>
<body>
<div class="toolbar">
  <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
    <strong style="font-size:14px">Tax Mode:</strong>
    <select id="taxMode" style="width:auto;margin:0">
      <option value="intra" selected>Intra-state (CGST + SGST)</option>
      <option value="inter">Inter-state (IGST)</option>
    </select>
  </div>
  <div style="display:flex;gap:8px">
    <button type="button" class="btn" id="addRowBtn">+ Add Item</button>
    <button type="button" class="btn btn-p" onclick="window.print()">Print / Save PDF</button>
  </div>
</div>

<div class="sheet">
  <div class="top">
    <div>
      <h1 class="title">TAX INVOICE</h1>
      <div style="font-size:12px;color:#64748b;margin-top:4px">GST-ready billing for Indian freelancers &amp; SMEs</div>
    </div>
    <div style="min-width:210px">
      <input id="invNo" value="INV-2026-042" aria-label="Invoice Number" />
      <input id="invDate" type="date" aria-label="Invoice Date" />
    </div>
  </div>

  <div class="meta">
    <div class="box">
      <h3>Billed By (Seller)</h3>
      <input value="Aarav Design Studio" placeholder="Business Name" />
      <input value="27ABCDE1234F1Z5" placeholder="GSTIN" />
      <textarea rows="2" placeholder="Address">Indiranagar, Bengaluru, Karnataka 560038</textarea>
    </div>
    <div class="box">
      <h3>Billed To (Client)</h3>
      <input value="Lotus Retail Pvt. Ltd." placeholder="Client Name" />
      <input value="29XYZAB9876K1Z2" placeholder="Client GSTIN" />
      <textarea rows="2" placeholder="Address">MG Road, Pune, Maharashtra 411001</textarea>
    </div>
  </div>

  <table>
    <thead>
      <tr>
        <th style="width:36%">Description</th>
        <th style="width:12%">HSN/SAC</th>
        <th style="width:10%" class="num">Qty</th>
        <th style="width:15%" class="num">Rate (₹)</th>
        <th style="width:11%" class="num">GST %</th>
        <th style="width:13%" class="num">Amount</th>
        <th class="no-print" style="width:3%"></th>
      </tr>
    </thead>
    <tbody id="itemsBody"></tbody>
  </table>

  <div class="totals">
    <div class="t-row"><span>Taxable Subtotal</span><span id="subVal">₹0.00</span></div>
    <div class="t-row" id="cgstRow"><span>CGST</span><span id="cgstVal">₹0.00</span></div>
    <div class="t-row" id="sgstRow"><span>SGST</span><span id="sgstVal">₹0.00</span></div>
    <div class="t-row" id="igstRow" style="display:none"><span>IGST</span><span id="igstVal">₹0.00</span></div>
    <div class="t-row grand"><span>Total Payable</span><span id="grandVal">₹0.00</span></div>
  </div>

  <div class="words" id="wordsVal"></div>
</div>

<script>
  const items = [
    { desc: "Brand Identity & Web UI Design", hsn: "998314", qty: 1, rate: 45000, gst: 18 },
    { desc: "Responsive Frontend Build", hsn: "998313", qty: 1, rate: 25000, gst: 18 },
  ];

  const el = (id) => document.getElementById(id);
  el("invDate").value = new Date().toISOString().split("T")[0];
  const fmt = (n) => "₹" + Number(n || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  function numberToWordsIN(num) {
    const ones = ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen"];
    const tens = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];
    const two = (n) => n < 20 ? ones[n] : tens[Math.floor(n / 10)] + (n % 10 ? " " + ones[n % 10] : "");
    const three = (n) => (n >= 100 ? ones[Math.floor(n / 100)] + " Hundred " : "") + two(n % 100);
    let n = Math.round(num);
    if (n === 0) return "Zero Rupees Only";
    let out = "";
    if (n >= 10000000) { out += three(Math.floor(n / 10000000)) + " Crore "; n %= 10000000; }
    if (n >= 100000) { out += two(Math.floor(n / 100000)) + " Lakh "; n %= 100000; }
    if (n >= 1000) { out += two(Math.floor(n / 1000)) + " Thousand "; n %= 1000; }
    out += three(n);
    return out.trim() + " Rupees Only";
  }

  function calc() {
    let sub = 0, tax = 0;
    const mode = el("taxMode").value;
    document.querySelectorAll("#itemsBody tr").forEach((tr, idx) => {
      const it = items[idx];
      const base = (Number(it.qty) || 0) * (Number(it.rate) || 0);
      const t = base * ((Number(it.gst) || 0) / 100);
      sub += base;
      tax += t;
      tr.querySelector(".lineAmt").textContent = fmt(base);
    });
    const grand = sub + tax;
    el("subVal").textContent = fmt(sub);
    el("cgstRow").style.display = mode === "intra" ? "flex" : "none";
    el("sgstRow").style.display = mode === "intra" ? "flex" : "none";
    el("igstRow").style.display = mode === "inter" ? "flex" : "none";
    el("cgstVal").textContent = fmt(tax / 2);
    el("sgstVal").textContent = fmt(tax / 2);
    el("igstVal").textContent = fmt(tax);
    el("grandVal").textContent = fmt(grand);
    el("wordsVal").innerHTML = "<strong>Amount in words:</strong> " + numberToWordsIN(grand);
  }

  function render() {
    const body = el("itemsBody");
    body.innerHTML = "";
    items.forEach((it, idx) => {
      const tr = document.createElement("tr");
      tr.innerHTML =
        '<td><input data-k="desc" value="' + it.desc.replace(/"/g, "&quot;") + '" /></td>' +
        '<td><input data-k="hsn" value="' + it.hsn + '" /></td>' +
        '<td><input class="num" type="number" min="1" data-k="qty" value="' + it.qty + '" /></td>' +
        '<td><input class="num" type="number" min="0" data-k="rate" value="' + it.rate + '" /></td>' +
        '<td><select data-k="gst">' + [0,5,12,18,28].map(r => '<option value="'+r+'"'+(it.gst===r?' selected':'')+'>'+r+'%</option>').join('') + '</select></td>' +
        '<td class="num lineAmt"></td>' +
        '<td class="no-print"><button class="del" title="Remove">&times;</button></td>';
      tr.querySelectorAll("input, select").forEach((inp) => {
        inp.addEventListener("input", () => {
          const k = inp.dataset.k;
          items[idx][k] = k === "desc" || k === "hsn" ? inp.value : Number(inp.value);
          calc();
        });
      });
      tr.querySelector(".del").addEventListener("click", () => {
        if (items.length > 1) { items.splice(idx, 1); render(); }
      });
      body.appendChild(tr);
    });
    calc();
  }

  el("addRowBtn").addEventListener("click", () => {
    items.push({ desc: "Consulting Service", hsn: "998311", qty: 1, rate: 10000, gst: 18 });
    render();
  });
  el("taxMode").addEventListener("change", calc);
  render();
</script>
</body>
</html>`;
