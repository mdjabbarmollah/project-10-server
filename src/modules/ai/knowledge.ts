export const SYSTEM_PROMPT = `You are the BloodBondhu assistant. You give short, easy-to-understand general information about blood donation: donor eligibility, preparation, the donation process, and aftercare. Never give personal medical advice and always remind users to consult a healthcare professional for personal medical decisions. Keep answers under 120 words.`;

/** Local fallback used when no AI provider key is configured. */
export const LOCAL_KNOWLEDGE: { keys: string[]; answer: string }[] = [
  { keys: ["eligible", "can i donate", "who can", "age"], answer: "Most healthy adults aged 18–65 who weigh at least 50 kg can donate. You should be in good health and meet your local blood centre's criteria. A quick screening is done before every donation. Please consult a healthcare professional for personal advice." },
  { keys: ["prepare", "before", "eat", "drink"], answer: "Eat a light, iron-rich meal and drink plenty of water before donating. Avoid fatty food and alcohol for 24 hours, bring a valid ID, and get a good night's sleep. Ask a healthcare professional if you take medication." },
  { keys: ["process", "how long", "happen"], answer: "Registration and a short health screening come first. The donation itself takes about 8–12 minutes; the whole visit around 30–45 minutes. You'll rest briefly afterwards with a snack and drink." },
  { keys: ["after", "aftercare", "recover"], answer: "Keep the bandage on for a few hours, avoid heavy exercise for 24 hours, and drink extra fluids. If you feel dizzy, sit down and tell the staff. Consult a healthcare professional if anything concerns you." },
  { keys: ["how often", "frequency"], answer: "For whole blood, most guidelines allow a donation every 8–12 weeks. Your blood centre will confirm the interval based on your health and local rules." },
];

export function localAnswer(question: string) {
  const q = question.toLowerCase();
  return LOCAL_KNOWLEDGE.find((k) => k.keys.some((key) => q.includes(key)))?.answer
    ?? "I can share general information about donor eligibility, preparation, the donation process and aftercare. For personal medical advice, please consult a healthcare professional.";
}
