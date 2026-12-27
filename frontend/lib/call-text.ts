import type { CallProblem } from "./voice-connection.mjs";
import type { VoiceLanguage } from "./voice-language.mjs";

type CallText = {
  lang: string;
  title: string;
  hint: string;
  example: string;
  name: string;
  phone: string;
  why: string;
  who: string;
  next: string;
  change: string;
  badLink: string;
  orbTab: string;
  textTab: string;
  textEmpty: string;
  type: string;
  send: string;
  orCall: string;
  start: string;
  end: string;
  states: Record<string, string>;
  you: string;
  helper: string;
  check: string;
  yes: string;
  sending: string;
  sent: string;
  sentHint: string;
  notSent: string;
  again: string;
  board: string;
  light: string;
  dark: string;
  urgency: Record<string, string>;
  problems: Record<CallProblem, string>;
};
/** Everything a worker reads during a call. Short sentences, no technical words. */
export const CALL_TEXT: Record<VoiceLanguage, CallText> = {
  "en-IN": {
    lang: "en",
    title: "What is broken?",
    hint: "Press the button and talk. Say the machine, the problem and how urgent it is. Or ask how to use a machine.",
    example: "“CV-04 is making a grinding noise. High urgency.”",
    name: "Your name",
    phone: "Your phone number",
    why: "So the team can call you about this ticket. Your name shows on the board, your number does not.",
    who: "Who is calling?",
    next: "Continue",
    change: "Change",
    orbTab: "Voice",
    textTab: "Text",
    textEmpty: "Speak or type. The words appear here.",
    type: "Too noisy? Type here",
    send: "Send",
    orCall: "Or call",
    badLink: "This link does not work. Ask your supervisor for the right one.",
    start: "Start call",
    end: "End call",
    states: {
      connecting: "Connecting…",
      listening: "Listening. Speak now.",
      transcribing: "One moment…",
      thinking: "Checking…",
      speaking: "Speaking. You can interrupt.",
      interrupted: "Listening…",
      error: "Please say that again.",
    },
    you: "You",
    helper: "Fennvox",
    check: "Is this right?",
    yes: "Yes, send it",
    sending: "Sending…",
    sent: "Ticket sent",
    sentHint: "The maintenance team can see it now.",
    notSent: "The call ended before you said yes, so nothing was sent.",
    again: "Start another call",
    board: "Ticket board",
    light: "Light mode",
    dark: "Dark mode",
    urgency: { low: "Low", normal: "Normal", high: "High", critical: "Critical" },
    problems: {
      caller: "Enter your name and a phone number with at least 10 digits.",
      mic_blocked: "The microphone is blocked. Allow it in your browser settings, then try again.",
      mic_missing: "No microphone was found on this device.",
      mic_busy: "Another app is using the microphone. Close it, then try again.",
      insecure: "The microphone needs a secure link that starts with https.",
      offline: "No connection. Check your internet, then try again.",
      busy: "All lines are busy. Try again in a minute.",
      not_ready: "The helper is not running yet. Tell your supervisor.",
      visitor_limit: "That was a lot of calls from this connection. Try again in an hour.",
      daily_limit: "The calls for today are used up. Try again tomorrow.",
      time_limit: "The call reached its time limit. Start another one.",
      dropped: "The call dropped. Please try again.",
      retry: "Something went wrong. Please say that again.",
    },
  },
  "hi-IN": {
    lang: "hi",
    title: "क्या खराब है?",
    hint: "बटन दबाइए और बोलिए। मशीन, समस्या और कितना ज़रूरी है, यह बताइए। या पूछिए कि मशीन कैसे चलानी है।",
    example: "“CV-04 से घिसने की आवाज़ आ रही है। प्राथमिकता high है।”",
    name: "आपका नाम",
    phone: "आपका फ़ोन नंबर",
    why: "ताकि टीम इस टिकट के बारे में आपको फ़ोन कर सके। बोर्ड पर आपका नाम दिखेगा, नंबर नहीं।",
    who: "कौन बोल रहा है?",
    next: "आगे बढ़ें",
    change: "बदलें",
    orbTab: "आवाज़",
    textTab: "टेक्स्ट",
    textEmpty: "बोलिए या लिखिए। बातचीत यहाँ दिखेगी।",
    type: "शोर है? यहाँ लिखिए",
    send: "भेजें",
    orCall: "या फ़ोन कीजिए",
    badLink: "यह लिंक सही नहीं है। अपने सुपरवाइज़र से सही लिंक लीजिए।",
    start: "कॉल शुरू करें",
    end: "कॉल बंद करें",
    states: {
      connecting: "जोड़ रहे हैं…",
      listening: "सुन रहे हैं। अब बोलिए।",
      transcribing: "एक पल…",
      thinking: "जाँच रहे हैं…",
      speaking: "जवाब सुनिए। बीच में बोल सकते हैं।",
      interrupted: "सुन रहे हैं…",
      error: "कृपया फिर से बोलिए।",
    },
    you: "आप",
    helper: "Fennvox",
    check: "क्या यह सही है?",
    yes: "हाँ, भेज दो",
    sending: "भेज रहे हैं…",
    sent: "टिकट भेज दिया",
    sentHint: "मेंटेनेंस टीम इसे अभी देख सकती है।",
    notSent: "आपके हाँ बोलने से पहले कॉल बंद हो गई, इसलिए कुछ नहीं भेजा गया।",
    again: "एक और कॉल करें",
    board: "टिकट बोर्ड",
    light: "लाइट मोड",
    dark: "डार्क मोड",
    urgency: { low: "कम", normal: "सामान्य", high: "ज़्यादा", critical: "बहुत ज़्यादा" },
    problems: {
      caller: "अपना नाम और कम से कम 10 अंकों का फ़ोन नंबर लिखिए।",
      mic_blocked: "माइक बंद है। ब्राउज़र की सेटिंग में माइक चालू करके फिर कोशिश कीजिए।",
      mic_missing: "इस फ़ोन या कंप्यूटर पर माइक नहीं मिला।",
      mic_busy: "कोई दूसरा ऐप माइक चला रहा है। उसे बंद करके फिर कोशिश कीजिए।",
      insecure: "माइक के लिए https वाला सुरक्षित लिंक चाहिए।",
      offline: "कनेक्शन नहीं है। इंटरनेट देखकर फिर कोशिश कीजिए।",
      busy: "सभी लाइनें व्यस्त हैं। एक मिनट बाद फिर कोशिश कीजिए।",
      not_ready: "यह सेवा अभी चालू नहीं है। अपने सुपरवाइज़र को बताइए।",
      visitor_limit: "इस कनेक्शन से बहुत कॉल हो चुकी हैं। एक घंटे बाद फिर कोशिश कीजिए।",
      daily_limit: "आज की कॉल पूरी हो चुकी हैं। कल फिर कोशिश कीजिए।",
      time_limit: "कॉल का समय पूरा हो गया। नई कॉल शुरू कीजिए।",
      dropped: "कॉल कट गई। फिर से कोशिश कीजिए।",
      retry: "कुछ गड़बड़ हुई। कृपया फिर से बोलिए।",
    },
  },
  hinglish: {
    lang: "hi-Latn",
    title: "Kya kharab hai?",
    hint: "Button dabaiye aur boliye. Machine, problem aur kitna urgent hai, yeh bataiye. Ya poochhiye ki machine kaise chalani hai.",
    example: "“CV-04 se grinding noise aa rahi hai. Urgency high hai.”",
    name: "Aapka naam",
    phone: "Aapka phone number",
    why: "Taaki team is ticket ke baare mein aapko phone kar sake. Board par aapka naam dikhega, number nahi.",
    who: "Kaun bol raha hai?",
    next: "Aage badhein",
    change: "Badlein",
    orbTab: "Voice",
    textTab: "Text",
    textEmpty: "Boliye ya likhiye. Baatcheet yahan dikhegi.",
    type: "Shor hai? Yahan likhiye",
    send: "Bhejein",
    orCall: "Ya phone kijiye",
    badLink: "Yeh link sahi nahi hai. Apne supervisor se sahi link lijiye.",
    start: "Call shuru karein",
    end: "Call band karein",
    states: {
      connecting: "Connect ho raha hai…",
      listening: "Sun rahe hain. Ab boliye.",
      transcribing: "Ek second…",
      thinking: "Check kar rahe hain…",
      speaking: "Jawab suniye. Beech mein bol sakte hain.",
      interrupted: "Sun rahe hain…",
      error: "Please phir se boliye.",
    },
    you: "Aap",
    helper: "Fennvox",
    check: "Kya yeh sahi hai?",
    yes: "Haan, bhej do",
    sending: "Bhej rahe hain…",
    sent: "Ticket bhej diya",
    sentHint: "Maintenance team ise abhi dekh sakti hai.",
    notSent: "Aapke haan bolne se pehle call band ho gayi, isliye kuch nahi bheja gaya.",
    again: "Ek aur call karein",
    board: "Ticket board",
    light: "Light mode",
    dark: "Dark mode",
    urgency: { low: "Low", normal: "Normal", high: "High", critical: "Critical" },
    problems: {
      caller: "Apna naam aur kam se kam 10 digit ka phone number likhiye.",
      mic_blocked: "Mic band hai. Browser settings mein mic allow karke phir try kijiye.",
      mic_missing: "Is phone ya computer par mic nahi mila.",
      mic_busy: "Koi doosra app mic use kar raha hai. Use band karke phir try kijiye.",
      insecure: "Mic ke liye https wala secure link chahiye.",
      offline: "Connection nahi hai. Internet check karke phir try kijiye.",
      busy: "Sabhi lines busy hain. Ek minute baad phir try kijiye.",
      not_ready: "Yeh service abhi chalu nahi hai. Apne supervisor ko bataiye.",
      visitor_limit: "Is connection se bahut calls ho chuki hain. Ek ghante baad phir try kijiye.",
      daily_limit: "Aaj ki calls poori ho chuki hain. Kal phir try kijiye.",
      time_limit: "Call ka time poora ho gaya. Nayi call shuru kijiye.",
      dropped: "Call kat gayi. Phir se try kijiye.",
      retry: "Kuch gadbad hui. Please phir se boliye.",
    },
  },
};
