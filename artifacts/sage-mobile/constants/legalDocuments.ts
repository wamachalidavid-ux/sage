export type LegalDocumentSlug = "terms" | "privacy" | "ai-disclaimer";

export type LegalSection = {
  title: string;
  paragraphs: string[];
};

export type LegalDocument = {
  slug: LegalDocumentSlug;
  title: string;
  updatedAt: string;
  intro: string;
  sections: LegalSection[];
};

export const LEGAL_DOCUMENTS: Record<LegalDocumentSlug, LegalDocument> = {
  terms: {
    slug: "terms",
    title: "Terms of Service",
    updatedAt: "May 3, 2026",
    intro:
      "These terms govern use of Sage, including journaling, reflection tools, support features, and the optional AI companion.",
    sections: [
      {
        title: "Nature of Sage",
        paragraphs: [
          "Sage is a wellness and reflection app. It is not a medical device, emergency service, psychotherapy service, or substitute for licensed professional advice.",
          "You should not rely on Sage as the sole basis for medical, legal, financial, or safety-critical decisions.",
        ],
      },
      {
        title: "Accounts and Verification",
        paragraphs: [
          "Sage may require email verification before account access continues. You are responsible for keeping your login details and verification codes confidential.",
          "You are also responsible for making sure the email address connected to your account is accurate and accessible.",
        ],
      },
      {
        title: "User Content and Processing",
        paragraphs: [
          "You keep ownership of the journals, reflections, recordings, and other content you create in Sage.",
          "You give Sage a limited right to process that content only as needed to operate the app, provide requested features, maintain security, respond to support requests you choose to send, and comply with law.",
        ],
      },
      {
        title: "AI Companion",
        paragraphs: [
          "AI responses may be incomplete, inaccurate, too general, or unsuitable for your circumstances.",
          "When you actively use the AI companion, the message you send and limited recent conversation context may be transmitted through Sage's server-side AI pipeline to generate a reply.",
        ],
      },
      {
        title: "Deleting Your Account",
        paragraphs: [
          "You can request permanent account deletion from within the app settings when signed in.",
          "Deleting your account is intended to remove the account itself and clear local Sage records stored on the device, subject to limited retention that may be required for security, fraud prevention, or legal compliance.",
        ],
      },
      {
        title: "Liability and Law",
        paragraphs: [
          "To the extent permitted by law, Sage is provided on an as-is and as-available basis.",
          "Unless mandatory consumer law requires otherwise, these terms are interpreted under the applicable laws and consumer protections that govern your use of the service.",
        ],
      },
      {
        title: "Contact",
        paragraphs: [
          "Sage is operated by Wamachali Production.",
          "For support or legal questions, contact wamachaliproduction@gmail.com.",
        ],
      },
    ],
  },
  privacy: {
    slug: "privacy",
    title: "Privacy Policy",
    updatedAt: "May 3, 2026",
    intro:
      "This policy explains what Sage processes, what stays on your device, what leaves your device when you choose networked features, and how you can remove your data.",
    sections: [
      {
        title: "Data We Process",
        paragraphs: [
          "Depending on how you use Sage, this may include account data, profile information, mood check-ins, journal entries, sleep entries, routine preferences, and AI conversation text.",
          "Some content entered into Sage may amount to sensitive personal data, including wellbeing or mental-state information.",
        ],
      },
      {
        title: "What Stays on Your Device",
        paragraphs: [
          "Journals, check-ins, sleep entries, profile media, and local chat history are stored in private app storage on the device.",
          "Audio journals are stored only in app-private local storage and are not automatically uploaded for cloud backup.",
        ],
      },
      {
        title: "What Leaves Your Device",
        paragraphs: [
          "If you choose to use the AI companion, the message you send and limited recent conversation context may be transmitted to Sage's server-side AI pipeline to generate a response.",
          "If you choose to send support feedback, your message together with basic account details such as your email address, user identifier, consent version, app version, platform, and selected theme may be sent to Sage support systems.",
        ],
      },
      {
        title: "Support and Operations",
        paragraphs: [
          "Sage may process limited account and verification data to create and secure your account, verify your email address, and prevent misuse.",
          "Sage does not sell journals, private media, or reflection content.",
        ],
      },
      {
        title: "Your Controls and Deletion",
        paragraphs: [
          "You can delete local records stored on the device from settings without deleting the account itself.",
          "You can also request permanent account deletion from within the app settings when signed in. Subject to applicable law, you may also have rights to access, correct, delete, object, restrict, or request portability of your personal data.",
        ],
      },
      {
        title: "International Privacy Principles",
        paragraphs: [
          "Sage is intended to align with widely recognized privacy principles such as transparency, purpose limitation, data minimization, retention limits, security, and user choice.",
          "Where local law gives you additional privacy or consumer rights, those rights continue to apply.",
        ],
      },
      {
        title: "Contact",
        paragraphs: [
          "Sage is operated by Wamachali Production.",
          "For privacy questions, contact wamachaliproduction@gmail.com.",
        ],
      },
    ],
  },
  "ai-disclaimer": {
    slug: "ai-disclaimer",
    title: "AI & Wellness Disclaimer",
    updatedAt: "May 3, 2026",
    intro:
      "Sage is built for reflection and support, not for diagnosis, therapy, or emergency intervention.",
    sections: [
      {
        title: "Not Medical or Mental Health Care",
        paragraphs: [
          "Sage and its AI companion do not provide diagnosis, treatment, psychotherapy, crisis monitoring, or emergency intervention.",
          "Any content provided by Sage is for general wellness, self-reflection, and informational support only.",
        ],
      },
      {
        title: "AI Can Be Wrong",
        paragraphs: [
          "AI output may be inaccurate, incomplete, poorly timed, overly generic, or emotionally mismatched.",
          "You are responsible for how you interpret and act on app content.",
        ],
      },
      {
        title: "Emergencies",
        paragraphs: [
          "Do not use Sage for emergencies, self-harm crises, or urgent medical situations.",
          "If you are in immediate danger or need urgent help, contact local emergency services, a licensed professional, or an appropriate crisis line right away.",
        ],
      },
      {
        title: "User Discretion",
        paragraphs: [
          "You should not act solely on an AI response where the topic involves health, safety, abuse, self-harm, law, or other serious risk.",
          "Use the AI companion carefully and seek human professional help where appropriate.",
        ],
      },
      {
        title: "Optional Network Processing",
        paragraphs: [
          "Using the AI companion is optional. If you use it, your prompt and limited recent context may be sent through Sage's server-side AI pipeline to generate a response.",
          "If you do not want that processing, do not use the AI companion feature.",
        ],
      },
    ],
  },
};

export const LEGAL_DOCUMENT_LIST = [
  LEGAL_DOCUMENTS.terms,
  LEGAL_DOCUMENTS.privacy,
  LEGAL_DOCUMENTS["ai-disclaimer"],
];
