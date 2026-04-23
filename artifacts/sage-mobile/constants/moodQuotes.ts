export type MoodKey =
  | "anxious"
  | "sad"
  | "angry"
  | "numb"
  | "okay"
  | "hopeful"
  | "grateful"
  | "motivated";

export interface MoodOption {
  key: MoodKey;
  label: string;
  emoji: string;
  score: number;
}

export interface MoodQuote {
  quote: string;
  author: string;
  category: "Discipline" | "Growth" | "Mindset" | "Resilience" | "Success";
  prompt: string;
}

export const MOOD_OPTIONS: MoodOption[] = [
  { key: "anxious", label: "Anxious", emoji: "😰", score: 3 },
  { key: "sad", label: "Sad", emoji: "😔", score: 2 },
  { key: "angry", label: "Angry", emoji: "😤", score: 3 },
  { key: "numb", label: "Numb", emoji: "😶", score: 4 },
  { key: "okay", label: "Okay", emoji: "😐", score: 5 },
  { key: "hopeful", label: "Hopeful", emoji: "🌱", score: 7 },
  { key: "grateful", label: "Grateful", emoji: "🙏", score: 8 },
  { key: "motivated", label: "Motivated", emoji: "🔥", score: 9 },
];

export const MOOD_QUOTES: Record<MoodKey, MoodQuote[]> = {
  anxious: [
    { quote: "Courage and effort build great momentum.", author: "Buddha", category: "Resilience", prompt: "Name one small thing you can do in the next ten minutes." },
    { quote: "Patient effort creates lasting success.", author: "Confucius", category: "Resilience", prompt: "What would feel one percent calmer right now?" },
    { quote: "Small efforts create remarkable growth.", author: "Benjamin Franklin", category: "Resilience", prompt: "Write the worry down, then write one gentle next step beside it." },
    { quote: "Clear purpose drives future victories.", author: "Albert Einstein", category: "Resilience", prompt: "What matters most beneath this anxious feeling?" },
  ],
  sad: [
    { quote: "Patient effort creates extraordinary results.", author: "William James", category: "Mindset", prompt: "What is one tender truth you can admit without judging yourself?" },
    { quote: "Small efforts create strong character.", author: "Thomas Edison", category: "Mindset", prompt: "What small comfort would help you feel less alone today?" },
    { quote: "Persistent work shapes strong character.", author: "Aristotle", category: "Mindset", prompt: "What feeling needs room to be named, not fixed?" },
    { quote: "Daily discipline builds future victories.", author: "Confucius", category: "Mindset", prompt: "What is one kind thing you can do for your future self?" },
  ],
  angry: [
    { quote: "Focused minds achieve lasting success.", author: "William James", category: "Mindset", prompt: "What boundary or need is your anger trying to protect?" },
    { quote: "Clear purpose drives extraordinary results.", author: "Thomas Edison", category: "Mindset", prompt: "What can you say clearly without causing more harm?" },
    { quote: "Focused minds achieve endless potential.", author: "Steve Jobs", category: "Mindset", prompt: "What would change if you paused before acting?" },
    { quote: "Consistent action produces future victories.", author: "William James", category: "Mindset", prompt: "What is the most respectful next move for you and others?" },
  ],
  numb: [
    { quote: "Patient effort creates endless potential.", author: "Maya Angelou", category: "Growth", prompt: "Notice three physical sensations, even if they feel small or neutral." },
    { quote: "Small efforts create lasting success.", author: "Confucius", category: "Growth", prompt: "What tiny sign tells you that you are still here?" },
    { quote: "Consistent action produces lasting success.", author: "William James", category: "Growth", prompt: "What color, sound, or texture can you pay attention to for one minute?" },
    { quote: "Persistent work shapes future victories.", author: "Albert Einstein", category: "Growth", prompt: "What would reconnect you with your body gently?" },
  ],
  okay: [
    { quote: "Learning every day grows powerful progress.", author: "Benjamin Franklin", category: "Success", prompt: "What is working well enough today?" },
    { quote: "Clear purpose drives lasting success.", author: "Leonardo Da Vinci", category: "Success", prompt: "What would make this ordinary moment a little more intentional?" },
    { quote: "Persistent work shapes lasting success.", author: "Ralph Waldo Emerson", category: "Success", prompt: "What do you want to keep steady today?" },
    { quote: "Learning every day grows endless potential.", author: "Buddha", category: "Success", prompt: "What did today teach you, even quietly?" },
  ],
  hopeful: [
    { quote: "Courage and effort build future victories.", author: "Steve Jobs", category: "Growth", prompt: "What possibility feels worth protecting?" },
    { quote: "Focused minds achieve meaningful achievement.", author: "Mark Twain", category: "Growth", prompt: "What is one sign that things can move forward?" },
    { quote: "Clear purpose drives future victories.", author: "Winston Churchill", category: "Growth", prompt: "What would you like to believe about the next chapter?" },
    { quote: "Consistent action produces future victories.", author: "Socrates", category: "Growth", prompt: "What can you do today to feed this hope?" },
  ],
  grateful: [
    { quote: "Small efforts create lasting success.", author: "Confucius", category: "Growth", prompt: "Name three things, however small, that are good right now." },
    { quote: "Determined hearts achieve meaningful achievement.", author: "Mahatma Gandhi", category: "Success", prompt: "Who or what made today lighter?" },
    { quote: "Patient effort creates endless potential.", author: "Maya Angelou", category: "Growth", prompt: "What do you want to remember from this season of life?" },
    { quote: "Persistent work shapes endless potential.", author: "Winston Churchill", category: "Success", prompt: "What ordinary gift have you been overlooking?" },
  ],
  motivated: [
    { quote: "Consistent action produces great momentum.", author: "Steve Jobs", category: "Discipline", prompt: "What is the first focused action you can take now?" },
    { quote: "Focused minds achieve extraordinary results.", author: "William James", category: "Discipline", prompt: "What distraction can you remove for the next half hour?" },
    { quote: "Determined hearts achieve future victories.", author: "Mahatma Gandhi", category: "Discipline", prompt: "What goal deserves your best energy today?" },
    { quote: "Learning every day grows future victories.", author: "Nelson Mandela", category: "Discipline", prompt: "What skill or habit are you ready to strengthen?" },
  ],
};
