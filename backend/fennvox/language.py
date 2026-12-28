"""Finite, grounded Hindi speech acts. Tool facts remain supplied by server records."""

from .tools import QUESTIONS, speech_for

HINDI_QUESTIONS = {
    "asset": "किस उपकरण में समस्या है? उसका एसेट आईडी या नाम बताइए।",
    "issue": "उपकरण में क्या खराबी दिखाई दे रही है?",
    "urgency": "इस समस्या की प्राथमिकता बताइए: low, normal, high या critical?",
    "confirmation": "टिकट का ड्राफ्ट देखिए। सही है तो हाँ बोलिए।",
    "clarify": "मैं उपकरण खोज सकता हूँ और रखरखाव टिकट का ड्राफ्ट बना सकता हूँ। क्या समस्या है?",
}

GREETINGS = {
    "en-IN": "Hello, you are connected to Fennvox. Which machine has a problem?",
    "hi-IN": "नमस्ते, आप Fennvox से जुड़ गए हैं। किस मशीन में दिक्कत है?",
    "hinglish": "Namaste, aap Fennvox se connect ho gaye hain. Kis machine mein dikkat hai?",
}
NO_NOTES = {
    "en-IN": "I have no notes about that for this machine. Please ask your supervisor.",
    "hi-IN": "इस मशीन के बारे में यह जानकारी मेरे पास नहीं है। अपने सुपरवाइज़र से पूछिए।",
    "hinglish": "Is machine ki yeh jaankari mere paas nahi hai. Apne supervisor se poochhiye.",
}


def question(field: str, language: str) -> str:
    return QUESTIONS[field] if language == "en-IN" else HINDI_QUESTIONS[field]


def result_speech(name: str, result: dict, language: str) -> str:
    if language == "en-IN":
        return speech_for(name, result)
    if result.get("error_code") == "policy_blocked":
        return (
            (
                "Yeh action workspace Permissions mein disabled hai. Koi action nahi hua. "
                "Supervisor wahan rule review kar sakte hain; main ise khud enable nahi karunga."
            )
            if language == "hinglish"
            else (
                "यह काम कार्यक्षेत्र की Permissions में बंद है। कोई कार्रवाई नहीं हुई। "
                "सुपरवाइज़र वहाँ नियम देख सकते हैं; मैं इसे खुद चालू नहीं करूँगा।"
            )
        )
    if result.get("outcome") == "ambiguous":
        return (
            "Ek se zyada equipment match hue. Exact asset ID batayein; abhi koi select nahi hua."
            if language == "hinglish"
            else "एक से अधिक उपकरण मिले। सही एसेट आईडी बताइए; अभी कोई उपकरण नहीं चुना गया है।"
        )
    if "error" in result:
        return "यह काम पूरा नहीं हुआ। जानकारी जाँचकर दोबारा कोशिश कीजिए।"
    if name == "lookup_equipment":
        return (
            " ".join(
                f"{a['name']}, एसेट {a['asset_id']}, स्थान {a['location']}।"
                for a in result["equipment"]
            )
            or "उपकरण नहीं मिला। एसेट आईडी या नाम जाँचिए।"
        )
    if name == "list_existing_tickets":
        if result["tickets"]:
            return f"इस मशीन का टिकट {result['tickets'][0]['id']} पहले से खुला है। नया टिकट नहीं बनेगा।"
        return "इस मशीन का कोई खुला टिकट नहीं है।"
    if "existing_ticket" in result:
        return f"टिकट {result['existing_ticket']['id']} पहले से मौजूद है। नया ड्राफ्ट नहीं बना।"
    if "draft" in result:
        d = result["draft"]
        return (
            f"एसेट {d['asset_id']} के लिए {d['reported_urgency']} प्राथमिकता का ड्राफ्ट तैयार है। "
            f"समस्या: {d['issue'].rstrip(' .।')}। सही है तो हाँ बोलिए।"
        )
    t = result["ticket"]
    if t["duplicate"]:
        return f"टिकट {t['id']} पहले से मौजूद है। दूसरा टिकट नहीं बनाया गया।"
    return f"एसेट {t['asset_id']} के लिए टिकट {t['id']} बन गया है।"
