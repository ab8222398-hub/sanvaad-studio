import {
  GST_INVOICE_HTML,
  HOME_LOAN_EMI_HTML,
  UPI_CALCULATOR_HTML,
} from "./templates/financeAndBusiness";
import {
  EXPENSE_SPLITTER_HTML,
  HINDI_FLASHCARDS_HTML,
  REGIONAL_NEWS_FEED_HTML,
} from "./templates/mediaEverydayLearning";

export type TemplateCategory = "Finance" | "Business" | "Media" | "Everyday" | "Learning";

export interface AppTemplate {
  id: string;
  name: string;
  category: TemplateCategory;
  badge: string;
  description: string;
  initialPrompt: string;
  summary: string;
  html: string;
}

export const TEMPLATE_CATEGORIES: Array<"All" | TemplateCategory> = [
  "All",
  "Finance",
  "Business",
  "Media",
  "Everyday",
  "Learning",
];

export const APP_TEMPLATES: AppTemplate[] = [
  {
    id: "upi-calculator",
    name: "UPI Payment & Split Calculator",
    category: "Finance",
    badge: "Finance · Payments",
    description:
      "Calculate GST, tips, cashback, per-person bill splits in ₹ INR, and generate instant shareable UPI payment URIs.",
    initialPrompt:
      "Load instant template: UPI Payment & Split Calculator (₹ INR, GST, tip, cashback, and UPI URI generator).",
    summary:
      "Loaded ready-to-use UPI calculator with bill splitting, GST/tip breakdown, cashback estimator, and copyable UPI link.",
    html: UPI_CALCULATOR_HTML,
  },
  {
    id: "regional-news-feed",
    name: "Regional News Feed",
    category: "Media",
    badge: "Media · Multilingual",
    description:
      "Multilingual Indian news digest with English, हिन्दी, বাংলা, and தமிழ் tabs, category filters, search, bookmarks, and reader modal.",
    initialPrompt:
      "Load instant template: Bharat Pulse Regional News Feed (sample multilingual edition with search & bookmarks).",
    summary:
      "Loaded ready-to-use multilingual news reader with 4 Indian script tabs, category filters, offline bookmarks, and article modal.",
    html: REGIONAL_NEWS_FEED_HTML,
  },
  {
    id: "home-loan-emi",
    name: "Home Loan EMI & Prepayment Planner",
    category: "Finance",
    badge: "Finance · INR",
    description:
      "Interactive loan sliders in ₹ lakhs/crores with SVG principal-vs-interest chart, prepayment savings, and annual schedule.",
    initialPrompt:
      "Load instant template: Home Loan EMI & Prepayment Planner (₹ INR, SVG chart, amortization table).",
    summary:
      "Loaded ready-to-use EMI planner with prepayment savings calculator, inline SVG donut chart, and year-by-year schedule.",
    html: HOME_LOAN_EMI_HTML,
  },
  {
    id: "gst-invoice-generator",
    name: "GST Invoice Generator",
    category: "Business",
    badge: "Business · Billing",
    description:
      "Create print-ready Indian tax invoices with CGST/SGST or IGST mode, HSN/SAC codes, dynamic line items, and amount in words.",
    initialPrompt:
      "Load instant template: GST Invoice Generator (CGST/SGST/IGST, printable layout, ₹ amount in words).",
    summary:
      "Loaded ready-to-use GST invoice maker with intra/inter-state tax switching, line-item editing, and PDF print layout.",
    html: GST_INVOICE_HTML,
  },
  {
    id: "expense-splitter",
    name: "Festival & Trip Expense Splitter",
    category: "Everyday",
    badge: "Everyday · Groups",
    description:
      "Track shared group expenses for Diwali parties, weddings, or trips and calculate the minimum settlements needed.",
    initialPrompt:
      "Load instant template: Festival & Trip Expense Splitter (₹ INR, net balances, minimum settlements).",
    summary:
      "Loaded ready-to-use group expense splitter with participant management, expense log, balances, and settlement optimizer.",
    html: EXPENSE_SPLITTER_HTML,
  },
  {
    id: "hindi-flashcards",
    name: "Hindi–English Phrase Flashcards",
    category: "Learning",
    badge: "Learning · Bilingual",
    description:
      "Interactive flip cards with Devanagari script, Hinglish pronunciation, polite 'Aap' cultural notes, and progress tracking.",
    initialPrompt:
      "Load instant template: Hindi–English Phrase Flashcards (Devanagari, Hinglish, cultural notes, progress bar).",
    summary:
      "Loaded ready-to-use bilingual flashcard deck with category filtering, keyboard shortcuts, and saved learned progress.",
    html: HINDI_FLASHCARDS_HTML,
  },
];
