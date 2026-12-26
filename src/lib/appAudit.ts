export type AuditCategory = "mobile" | "seo" | "accessibility" | "safety";
export type AuditStatus = "pass" | "warn" | "fail";

export interface AuditCheck {
  id: string;
  category: AuditCategory;
  status: AuditStatus;
  title: string;
  detail: string;
  recommendation?: string;
}

export interface AppAuditReport {
  score: number;
  passed: number;
  warnings: number;
  failed: number;
  checks: AuditCheck[];
  fixPrompt: string;
}

const STATUS_POINTS: Record<AuditStatus, number> = {
  pass: 1,
  warn: 0.5,
  fail: 0,
};

function getAssociatedLabel(el: Element, doc: Document): boolean {
  if (el.getAttribute("aria-label")?.trim() || el.getAttribute("aria-labelledby")?.trim()) {
    return true;
  }
  if (el.closest("label")) return true;
  const id = el.getAttribute("id");
  if (id) {
    const escaped = id.replace(/"/g, '\\"');
    if (doc.querySelector(`label[for="${escaped}"]`)) return true;
  }
  const type = (el.getAttribute("type") || "").toLowerCase();
  if (type === "hidden" || type === "submit" || type === "button" || type === "reset") {
    return true;
  }
  return false;
}

export function auditGeneratedHtml(html: string): AppAuditReport {
  const parser = new DOMParser();
  const doc = parser.parseFromString(html || "", "text/html");
  const checks: AuditCheck[] = [];

  const add = (check: AuditCheck) => checks.push(check);

  // ── Mobile ─────────────────────────────────────────────────────────────────
  const viewportMeta = doc.querySelector('meta[name="viewport"]');
  const viewportContent = viewportMeta?.getAttribute("content") || "";
  if (viewportMeta && /width\s*=\s*device-width/i.test(viewportContent)) {
    add({
      id: "mobile-viewport",
      category: "mobile",
      status: "pass",
      title: "Responsive viewport meta tag",
      detail: `Configured as "${viewportContent}".`,
    });
  } else {
    add({
      id: "mobile-viewport",
      category: "mobile",
      status: "fail",
      title: "Missing responsive viewport meta tag",
      detail: "Phones will zoom out to desktop width instead of scaling cleanly.",
      recommendation: 'Add <meta name="viewport" content="width=device-width, initial-scale=1.0"> inside <head>.',
    });
  }

  const rawStyleText = Array.from(doc.querySelectorAll("style"))
    .map((s) => s.textContent || "")
    .join("\n");
  const styleText = rawStyleText.replace(/\/\*[\s\S]*?\*\//g, "");
  const hasMediaQuery = /@media\s*\(/i.test(styleText);
  const hasFluidTailwind =
    /\b(sm:|md:|lg:|xl:|grid-cols-|flex-wrap|max-w-)\b/.test(html) ||
    /grid-template-columns\s*:.*(minmax|auto-fit|auto-fill)/i.test(styleText);
  if (hasMediaQuery || hasFluidTailwind) {
    add({
      id: "mobile-responsive-layout",
      category: "mobile",
      status: "pass",
      title: "Responsive layout rules detected",
      detail: hasMediaQuery
        ? "Includes CSS @media breakpoints for smaller viewports."
        : "Uses fluid grid/flex breakpoints for mobile and desktop.",
    });
  } else {
    add({
      id: "mobile-responsive-layout",
      category: "mobile",
      status: "warn",
      title: "No explicit mobile breakpoints found",
      detail: "Multi-column layouts may feel cramped on narrow phone screens.",
      recommendation: "Add responsive @media rules (e.g. max-width: 640px) or fluid grid stacking for mobile viewports.",
    });
  }

  const fixedWidthMatches = styleText.match(/(?:^|[;{\s])width\s*:\s*([5-9]\d{2}|\d{4,})px/gi) || [];
  const inlineFixedMatches = Array.from(doc.querySelectorAll("[style]")).filter((el) => {
    const st = el.getAttribute("style") || "";
    return /(?:^|;)\s*width\s*:\s*([5-9]\d{2}|\d{4,})px/i.test(st) && !/max-width/i.test(st);
  });
  if (fixedWidthMatches.length === 0 && inlineFixedMatches.length === 0) {
    add({
      id: "mobile-overflow",
      category: "mobile",
      status: "pass",
      title: "No wide fixed-pixel containers",
      detail: "No obvious fixed pixel widths above 500px causing horizontal scroll.",
    });
  } else {
    const total = fixedWidthMatches.length + inlineFixedMatches.length;
    add({
      id: "mobile-overflow",
      category: "mobile",
      status: "warn",
      title: `${total} potential horizontal overflow ${total === 1 ? "rule" : "rules"}`,
      detail: "Fixed pixel widths of 500px or more can overflow on 390px mobile screens.",
      recommendation: "Replace fixed width values >= 500px with width: 100% and max-width constraints.",
    });
  }

  const hasOverflowHidden = /overflow-x\s*:\s*(hidden|clip)/i.test(styleText) || /overflow-x-hidden/.test(html);
  const uses100vw = /width\s*:\s*100vw/i.test(styleText);
  if (uses100vw && !hasOverflowHidden) {
    add({
      id: "mobile-100vw",
      category: "mobile",
      status: "warn",
      title: "Uses width: 100vw without overflow-x guard",
      detail: "100vw can trigger unwanted sideways scrolling when scrollbars appear.",
      recommendation: "Switch width: 100vw to width: 100% or add overflow-x: clip on body.",
    });
  } else {
    add({
      id: "mobile-100vw",
      category: "mobile",
      status: "pass",
      title: "Clean viewport width handling",
      detail: "No unguarded 100vw scrollbar overflow pattern detected.",
    });
  }

  // ── SEO ────────────────────────────────────────────────────────────────────
  const titleText = doc.querySelector("title")?.textContent?.trim() || "";
  if (titleText.length >= 10 && titleText.length <= 70) {
    add({
      id: "seo-title",
      category: "seo",
      status: "pass",
      title: "Page title length looks great",
      detail: `"${titleText}" (${titleText.length} chars).`,
    });
  } else if (titleText.length > 0) {
    add({
      id: "seo-title",
      category: "seo",
      status: "warn",
      title: titleText.length < 10 ? "Page title is very short" : "Page title is longer than 70 chars",
      detail: `"${titleText}" (${titleText.length} chars). Aim for 10–65 characters.`,
      recommendation: "Refine the <title> tag to a clear, concise 10–65 character name.",
    });
  } else {
    add({
      id: "seo-title",
      category: "seo",
      status: "fail",
      title: "Missing <title> tag",
      detail: "Browser tabs, bookmarks, and search results need a descriptive page title.",
      recommendation: "Add a clear <title> element inside <head>.",
    });
  }

  const metaDesc = doc.querySelector('meta[name="description"]')?.getAttribute("content")?.trim() || "";
  if (metaDesc.length >= 30 && metaDesc.length <= 170) {
    add({
      id: "seo-description",
      category: "seo",
      status: "pass",
      title: "Meta description configured",
      detail: `${metaDesc.length} characters ready for search snippets.`,
    });
  } else if (metaDesc.length > 0) {
    add({
      id: "seo-description",
      category: "seo",
      status: "warn",
      title: "Meta description length needs tuning",
      detail: `Currently ${metaDesc.length} chars. Aim for 50–160 characters.`,
      recommendation: 'Rewrite <meta name="description"> to summarize the page in 50–160 characters.',
    });
  } else {
    add({
      id: "seo-description",
      category: "seo",
      status: "fail",
      title: "Missing meta description",
      detail: "Search engines and link previews have no summary text to show.",
      recommendation: 'Add <meta name="description" content="..."> summarizing the app or site.',
    });
  }

  const ogTitle = doc.querySelector('meta[property="og:title"]')?.getAttribute("content")?.trim() || "";
  const ogDesc = doc.querySelector('meta[property="og:description"]')?.getAttribute("content")?.trim() || "";
  if (ogTitle && ogDesc) {
    add({
      id: "seo-opengraph",
      category: "seo",
      status: "pass",
      title: "OpenGraph share tags present",
      detail: "Links shared on WhatsApp and social apps will render rich titles.",
    });
  } else {
    add({
      id: "seo-opengraph",
      category: "seo",
      status: "warn",
      title: "OpenGraph share tags incomplete",
      detail: "Adding og:title and og:description improves WhatsApp and social previews.",
      recommendation: 'Add <meta property="og:title"> and <meta property="og:description"> in <head>.',
    });
  }

  const htmlLang = doc.documentElement.getAttribute("lang")?.trim() || "";
  if (htmlLang) {
    add({
      id: "seo-lang",
      category: "seo",
      status: "pass",
      title: "Document language declared",
      detail: `<html lang="${htmlLang}"> helps screen readers and search engines.`,
    });
  } else {
    add({
      id: "seo-lang",
      category: "seo",
      status: "fail",
      title: "Missing lang attribute on <html>",
      detail: "Screen readers need the page language to pronounce text accurately.",
      recommendation: 'Set a valid lang attribute on <html> (e.g., lang="en" or lang="hi").',
    });
  }

  const h1Count = doc.querySelectorAll("h1").length;
  if (h1Count === 1) {
    add({
      id: "seo-h1",
      category: "seo",
      status: "pass",
      title: "Single primary <h1> heading",
      detail: "Clear semantic heading structure for readers and crawlers.",
    });
  } else if (h1Count === 0) {
    add({
      id: "seo-h1",
      category: "seo",
      status: "warn",
      title: "No <h1> heading found",
      detail: "Pages benefit from one clear primary heading describing the screen.",
      recommendation: "Add a single semantic <h1> heading for the main page or app title.",
    });
  } else {
    add({
      id: "seo-h1",
      category: "seo",
      status: "warn",
      title: `${h1Count} <h1> headings detected`,
      detail: "Using one <h1> and <h2>/<h3> for sub-sections keeps hierarchy crisp.",
      recommendation: "Keep a single primary <h1> and demote secondary headings to <h2> or <h3>.",
    });
  }

  // ── Accessibility ──────────────────────────────────────────────────────────
  const imgs = Array.from(doc.querySelectorAll("img"));
  const missingAlt = imgs.filter((img) => {
    const isDecorative =
      img.getAttribute("aria-hidden") === "true" || img.getAttribute("role") === "presentation";
    if (isDecorative) return false;
    return !img.hasAttribute("alt") || img.getAttribute("alt")?.trim() === "";
  });
  if (missingAlt.length === 0) {
    add({
      id: "a11y-img-alt",
      category: "accessibility",
      status: "pass",
      title: imgs.length === 0 ? "No unlabeled images" : `All ${imgs.length} images have alt text`,
      detail:
        imgs.length === 0
          ? "No <img> elements missing alternative descriptions."
          : "Every content image provides accessible alternative text.",
    });
  } else {
    add({
      id: "a11y-img-alt",
      category: "accessibility",
      status: "fail",
      title: `${missingAlt.length} ${missingAlt.length === 1 ? "image" : "images"} missing alt text`,
      detail: "Screen readers cannot describe images without meaningful alt attributes.",
      recommendation: 'Add descriptive alt="..." text to all content images (or aria-hidden="true" for decorative ones).',
    });
  }

  const controls = Array.from(doc.querySelectorAll("input, select, textarea"));
  const unlabeledControls = controls.filter((el) => !getAssociatedLabel(el, doc));
  if (unlabeledControls.length === 0) {
    add({
      id: "a11y-form-labels",
      category: "accessibility",
      status: "pass",
      title:
        controls.length === 0
          ? "No unlabeled form inputs"
          : `All ${controls.length} form inputs labeled`,
      detail:
        controls.length === 0
          ? "No interactive form controls missing labels."
          : "Every input, select, and textarea has a label or aria-label.",
    });
  } else {
    add({
      id: "a11y-form-labels",
      category: "accessibility",
      status: "warn",
      title: `${unlabeledControls.length} form ${unlabeledControls.length === 1 ? "input lacks" : "inputs lack"} a label`,
      detail: "Placeholders alone disappear while typing and aren't read reliably as labels.",
      recommendation: "Connect every input, select, and textarea to a <label for> or add a clear aria-label.",
    });
  }

  const interactiveEls = Array.from(doc.querySelectorAll("button, a[href]"));
  const emptyInteractive = interactiveEls.filter((el) => {
    const text = (el.textContent || "").trim();
    const aria = el.getAttribute("aria-label")?.trim() || el.getAttribute("title")?.trim() || "";
    const imgAlt = el.querySelector("img[alt]")?.getAttribute("alt")?.trim() || "";
    return !text && !aria && !imgAlt;
  });
  if (emptyInteractive.length === 0) {
    add({
      id: "a11y-button-names",
      category: "accessibility",
      status: "pass",
      title: "Interactive controls have names",
      detail: "Buttons and links expose readable text or aria-label names.",
    });
  } else {
    add({
      id: "a11y-button-names",
      category: "accessibility",
      status: "fail",
      title: `${emptyInteractive.length} icon button/link missing label`,
      detail: "Icon-only buttons need an aria-label so assistive tech can announce them.",
      recommendation: "Add descriptive aria-label attributes to every icon-only button or link.",
    });
  }

  const hasMainLandmark = Boolean(doc.querySelector("main, [role='main']"));
  add(
    hasMainLandmark
      ? {
          id: "a11y-landmark",
          category: "accessibility",
          status: "pass",
          title: "Semantic <main> landmark present",
          detail: "Keyboard and screen-reader users can jump straight to primary content.",
        }
      : {
          id: "a11y-landmark",
          category: "accessibility",
          status: "warn",
          title: "No <main> landmark element",
          detail: "Wrapping the core interface in <main> improves landmark navigation.",
          recommendation: "Wrap the primary content area in a semantic <main> element.",
        }
  );

  // ── Safety ─────────────────────────────────────────────────────────────────
  const rawScriptText = Array.from(doc.querySelectorAll("script"))
    .map((s) => s.textContent || "")
    .join("\n");
  const scriptText = rawScriptText
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:\\])\/\/.*$/gm, "$1");
  const usesBlockingDialogs = /\b(?:window\.)?(?:alert|confirm|prompt)\s*\(/.test(scriptText);
  if (usesBlockingDialogs) {
    add({
      id: "safety-dialogs",
      category: "safety",
      status: "warn",
      title: "Uses browser alert/confirm/prompt popups",
      detail: "Native blocking popups look dated and can fail inside sandboxed frames.",
      recommendation: "Replace alert(), confirm(), and prompt() calls with clean in-page toasts or modals.",
    });
  } else {
    add({
      id: "safety-dialogs",
      category: "safety",
      status: "pass",
      title: "No blocking browser dialogs",
      detail: "Runs smoothly inside sandboxed previews without native popups.",
    });
  }

  const hasJsUrl = Array.from(doc.querySelectorAll("a[href], [src]")).some((el) => {
    const val = (el.getAttribute("href") || el.getAttribute("src") || "").trim().toLowerCase();
    return val.startsWith("javascript:");
  });
  if (hasJsUrl) {
    add({
      id: "safety-js-url",
      category: "safety",
      status: "fail",
      title: "Unsafe javascript: URL detected",
      detail: "javascript: URLs should be replaced with proper event handlers.",
      recommendation: "Replace javascript: href/src links with button elements and click listeners.",
    });
  } else {
    add({
      id: "safety-js-url",
      category: "safety",
      status: "pass",
      title: "Clean link & script URLs",
      detail: "No inline javascript: protocol URLs found.",
    });
  }

  const totalWeight = checks.length || 1;
  const rawPoints = checks.reduce((sum, c) => sum + STATUS_POINTS[c.status], 0);
  const score = Math.round((rawPoints / totalWeight) * 100);
  const passed = checks.filter((c) => c.status === "pass").length;
  const warnings = checks.filter((c) => c.status === "warn").length;
  const failed = checks.filter((c) => c.status === "fail").length;

  const issues = checks.filter((c) => c.status !== "pass" && c.recommendation);
  const fixPrompt =
    issues.length === 0
      ? ""
      : [
          "Please update this HTML app to fix the following pre-launch mobile, SEO, accessibility, and safety audit issues without changing existing visual design or core features:",
          ...issues.map((issue, i) => `${i + 1}. [${issue.category.toUpperCase()}] ${issue.recommendation}`),
        ].join("\n");

  return { score, passed, warnings, failed, checks, fixPrompt };
}
