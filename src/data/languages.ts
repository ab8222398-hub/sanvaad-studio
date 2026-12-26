import type { LanguageOption, ToneMode } from "../types";

export const INDIAN_LANGUAGES: LanguageOption[] = [
  {
    code: "auto",
    label: "Auto-detect",
    nativeLabel: "Auto",
    scriptHint: "Matches your script",
    greeting: "Namaste",
    placeholder: "Ask anything in English, Hinglish, हिन्दी, தமிழ், తెలుగు, বাংলা...",
  },
  {
    code: "en",
    label: "Indian English",
    nativeLabel: "English (IN)",
    scriptHint: "Latin",
    greeting: "Namaste",
    placeholder: "Ask Samvaad anything...",
  },
  {
    code: "hinglish",
    label: "Hinglish",
    nativeLabel: "Hinglish",
    scriptHint: "Roman Hindi",
    greeting: "Namaste ji",
    placeholder: "Kuch bhi poochiye — Hinglish mein likhein ya bolein...",
  },
  {
    code: "hi",
    label: "Hindi",
    nativeLabel: "हिन्दी",
    scriptHint: "Devanagari",
    greeting: "नमस्ते",
    placeholder: "संवाद से कुछ भी पूछें...",
  },
  {
    code: "ta",
    label: "Tamil",
    nativeLabel: "தமிழ்",
    scriptHint: "Tamil",
    greeting: "வணக்கம்",
    placeholder: "எதையும் கேளுங்கள்...",
  },
  {
    code: "te",
    label: "Telugu",
    nativeLabel: "తెలుగు",
    scriptHint: "Telugu",
    greeting: "నమస్కారం",
    placeholder: "ఏదైనా అడగండి...",
  },
  {
    code: "bn",
    label: "Bengali",
    nativeLabel: "বাংলা",
    scriptHint: "Bengali",
    greeting: "নমস্কার",
    placeholder: "যে কোনো কিছু জিজ্ঞাসা করুন...",
  },
  {
    code: "mr",
    label: "Marathi",
    nativeLabel: "मराठी",
    scriptHint: "Devanagari",
    greeting: "नमस्कार",
    placeholder: "काहीही विचारा...",
  },
  {
    code: "gu",
    label: "Gujarati",
    nativeLabel: "ગુજરાતી",
    scriptHint: "Gujarati",
    greeting: "નમસ્તે",
    placeholder: "કંઈ પણ પૂછો...",
  },
  {
    code: "kn",
    label: "Kannada",
    nativeLabel: "ಕನ್ನಡ",
    scriptHint: "Kannada",
    greeting: "ನಮಸ್ಕಾರ",
    placeholder: "ಏನಾದರೂ ಕೇಳಿ...",
  },
  {
    code: "ml",
    label: "Malayalam",
    nativeLabel: "മലയാളം",
    scriptHint: "Malayalam",
    greeting: "നമസ്കാരം",
    placeholder: "എന്തും ചോദിക്കാം...",
  },
  {
    code: "pa",
    label: "Punjabi",
    nativeLabel: "ਪੰਜਾਬੀ",
    scriptHint: "Gurmukhi",
    greeting: "ਸਤਿ ਸ੍ਰੀ ਅਕਾਲ",
    placeholder: "ਕੁਝ ਵੀ ਪੁੱਛੋ...",
  },
  {
    code: "or",
    label: "Odia",
    nativeLabel: "ଓଡ଼ିଆ",
    scriptHint: "Odia",
    greeting: "ନমସ୍କାର",
    placeholder: "କିଛି ବି ପଚାରନ୍ତୁ...",
  },
  {
    code: "as",
    label: "Assamese",
    nativeLabel: "অসমীয়া",
    scriptHint: "Assamese",
    greeting: "নমস্কাৰ",
    placeholder: "যিকোনো কথা সোধক...",
  },
  {
    code: "ur",
    label: "Urdu",
    nativeLabel: "اردو",
    scriptHint: "Nastaliq",
    greeting: "آداب",
    placeholder: "کچھ بھی پوچھیں...",
    rtl: true,
  },
];

export const TONE_OPTIONS: Array<{ value: ToneMode; label: string; description: string }> = [
  { value: "balanced", label: "Balanced", description: "Clear, polite, and natural for everyday help" },
  { value: "warm", label: "Warm & friendly", description: "Conversational, encouraging, like chatting over chai" },
  { value: "formal", label: "Formal & respectful", description: "Proper honorifics (Aap/Ji) for elders, work, and letters" },
  { value: "concise", label: "Concise", description: "Direct answers first with tight structure" },
];

export const VOICE_OPTIONS: Array<{ value: string; label: string; description: string }> = [
  { value: "Kore", label: "Meera (Kore)", description: "Warm, balanced neutral voice" },
  { value: "Zephyr", label: "Ananya (Zephyr)", description: "Bright, clear conversational voice" },
  { value: "Charon", label: "Rohan (Charon)", description: "Calm, composed narration voice" },
  { value: "Puck", label: "Kabir (Puck)", description: "Energetic, friendly voice" },
];

export interface StarterPrompt {
  id: string;
  category: string;
  title: string;
  prompt: string;
}

export function getStarterPrompts(languageCode: string): StarterPrompt[] {
  if (languageCode === "hi") {
    return [
      {
        id: "hi-1",
        category: "लेखन और शिष्टाचार",
        title: "परिवार के लिए निमंत्रण संदेश",
        prompt: "दीदी की शादी के लिए रिश्तेदारों के WhatsApp ग्रुप में भेजने हेतु एक गरिमापूर्ण और आत्मीय हिंदी निमंत्रण संदेश लिखें।",
      },
      {
        id: "hi-2",
        category: "धन और नियम",
        title: "नई बनाम पुरानी टैक्स व्यवस्था",
        prompt: "₹12 लाख सालाना सैलरी पर नई और पुरानी इनकम टैक्स व्यवस्था (New vs Old Tax Regime) में कौन सी बेहतर हो सकती है, सरल हिंदी में उदाहरण सहित समझाएं।",
      },
      {
        id: "hi-3",
        category: "अनुवाद और भाव",
        title: "कार्यालय ईमेल को विनम्र हिंदी में",
        prompt: "ऑफिस के सीनियर मैनेजर को 3 दिन की पारिवारिक छुट्टी के लिए एक शालीन और पेशेवर आवेदन पत्र लिखें।",
      },
      {
        id: "hi-4",
        category: "खानपान और संस्कृति",
        title: "सात्विक त्योहारी मेन्यू",
        prompt: "नवरात्रि या घर की पूजा के लिए बिना प्याज-लहसुन का एक स्वादिष्ट और संतुलित सात्विक भोजन मेन्यू सुझाएं।",
      },
    ];
  }

  if (languageCode === "hinglish") {
    return [
      {
        id: "hng-1",
        category: "Messages & Etiquette",
        title: "Manager ko polite leave message",
        prompt: "Mujhe Friday aur Monday chhutti chahiye ek family function ke liye. Boss ko Slack/WhatsApp pe bhejne ke liye ek respectful aur crisp Hinglish + English option likh do.",
      },
      {
        id: "hng-2",
        category: "Personal Finance",
        title: "SIP vs FD simple breakdown",
        prompt: "Agar main har mahine ₹10,000 save kar raha hoon 5 saal ke liye, toh FD aur Index Fund SIP mein kya farq hai? Simple Hinglish mein pros aur cons samjhao.",
      },
      {
        id: "hng-3",
        category: "Travel & Food",
        title: "Weekend Pune–Mahabaleshwar plan",
        prompt: "Mumbai ya Pune se 2 din ka budget family road trip plan banao Mahabaleshwar ke liye, best local khane ke stops ke saath.",
      },
      {
        id: "hng-4",
        category: "Nuanced Translation",
        title: "Angrezi idiom ka desi matlab",
        prompt: "English idioms jaise 'barking up the wrong tree', 'spill the tea', aur 'under the weather' ke natural Hindi/Hinglish equivalents batao daily examples ke saath.",
      },
    ];
  }

  if (languageCode === "ta") {
    return [
      {
        id: "ta-1",
        category: "கடிதம் & மரியாதை",
        title: "அலுவலக விடுப்பு கடிதம்",
        prompt: "குடும்ப விழாவிற்காக 2 நாட்கள் விடுப்பு கேட்டு எனது மேலாளருக்கு மரியாதையான மின்னஞ்சல் ஒன்றை தமிழில் எழுதித் தாருங்கள்.",
      },
      {
        id: "ta-2",
        category: "நிதி & சேமிப்பு",
        title: "PPF மற்றும் SIP வேறுபாடு",
        prompt: "மாதம் ₹5,000 சேமிக்க விரும்புகிறேன். PPF மற்றும் மியூச்சுவல் ஃபண்ட் SIP இடையே உள்ள முக்கிய வேறுபாடுகளை எளிமையான தமிழில் விளக்குங்கள்.",
      },
      {
        id: "ta-3",
        category: "உணவு & பாரம்பரியம்",
        title: "தென்னிந்திய விருந்து திட்டம்",
        prompt: "வீட்டிற்கு வரும் விருந்தினர்களுக்காக ஒரு பாரம்பரிய சைவ மதிய உணவு விருந்து (வாழை இலை சாப்பாடு) பட்டியலைத் தயாரித்துத் தாருங்கள்.",
      },
      {
        id: "ta-4",
        category: "மொழிபெயர்ப்பு",
        title: "பழமொழிகளின் அர்த்தம்",
        prompt: "சில பிரபலமான தமிழ் பழமொழிகளையும் அவற்றிற்கு இணையான ஆங்கிலப் பழமொழிகளையும் எளிமையான விளக்கத்துடன் கூறுங்கள்.",
      },
    ];
  }

  if (languageCode === "bn") {
    return [
      {
        id: "bn-1",
        category: "চিঠি ও সৌজন্য",
        title: "অফিসে ছুটির আবেদন",
        prompt: "পারিবারিক অনুষ্ঠানের জন্য ৩ দিনের ছুটি চেয়ে অফিসের ম্যানেজারের কাছে পাঠানোর একটি মার্জিত চিঠি লিখে দিন।",
      },
      {
        id: "bn-2",
        category: "সঞ্চয় ও অর্থ",
        title: "SIP বনাম FD",
        prompt: "৫ বছরের জন্য মাসে ₹১০,০০০ জমাতে চাইলে FD আর Index Fund SIP-এর মধ্যে কোনটি কীভাবে কাজ করে, সহজ বাংলায় বোঝান।",
      },
      {
        id: "bn-3",
        category: "খাবার ও উৎসব",
        title: "নিরামিষ ভোজের মেনু",
        prompt: "বাড়ির পূজা বা বিশেষ অতিথির জন্য একটি সুস্বাদু বাঙালি নিরামিষ মেনুর তালিকা বানিয়ে দিন।",
      },
      {
        id: "bn-4",
        category: "অনুবাদ ও ভাবার্থ",
        title: "বাগধারার সহজ ব্যাখ্যা",
        prompt: "দৈনন্দিন জীবনে ব্যবহৃত ৫টি বাংলা বাগধারা এবং তাদের কাছাকাছি ইংরেজি প্রবাদ উদাহরণসহ বলুন।",
      },
    ];
  }

  return [
    {
      id: "en-1",
      category: "Drafting & etiquette",
      title: "Polite message for a family WhatsApp group",
      prompt: "Help me write a warm, respectful invitation message for my family WhatsApp group for a housewarming (Griha Pravesh) ceremony — give me options in English, Hinglish, and Hindi.",
    },
    {
      id: "en-2",
      category: "Money & everyday rules",
      title: "Compare Old vs New Tax Regime on ₹14 lakh",
      prompt: "Explain the practical difference between India's Old and New Income Tax Regime for a salaried professional earning ₹14 lakh a year, with clear calculations.",
    },
    {
      id: "en-3",
      category: "Regional food & festivals",
      title: "Sattvic festive menu with prep timeline",
      prompt: "Plan a festive, no-onion-no-garlic vegetarian lunch menu inspired by regional Indian dishes for 8 guests, including a quick morning prep order.",
    },
    {
      id: "en-4",
      category: "Translate with nuance",
      title: "Turn formal English into natural local speech",
      prompt: "Translate 'Please excuse the delay; I was travelling to my hometown and will confirm by evening' into natural, respectful Hinglish, Hindi, Tamil, and Marathi.",
    },
  ];
}

export const QUICK_TRANSLATE_TARGETS = [
  { code: "hi", label: "हिन्दी (Hindi)" },
  { code: "hinglish", label: "Hinglish" },
  { code: "ta", label: "தமிழ் (Tamil)" },
  { code: "te", label: "తెలుగు (Telugu)" },
  { code: "bn", label: "বাংলা (Bengali)" },
  { code: "mr", label: "मराठी (Marathi)" },
  { code: "gu", label: "ગુજરાતી (Gujarati)" },
  { code: "kn", label: "ಕನ್ನಡ (Kannada)" },
  { code: "ml", label: "മലയാളം (Malayalam)" },
  { code: "en", label: "Simpler English" },
];
