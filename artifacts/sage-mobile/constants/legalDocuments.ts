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
    title: "Terms & Conditions",
    updatedAt: "April 24, 2026",
    intro:
      "These terms govern use of Sage, including journaling, reflection tools, and the optional AI companion.",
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
        title: "User Content",
        paragraphs: [
          "You keep ownership of the journals, reflections, recordings, and other content you create in Sage.",
          "You give Sage a limited right to process that content only as needed to operate the app, provide requested features, maintain security, and comply with law.",
        ],
      },
      {
        title: "Acceptable Use",
        paragraphs: [
          "You may not use Sage for unlawful, harmful, abusive, fraudulent, or rights-infringing conduct.",
          "We may restrict access where reasonably necessary to protect users, comply with law, or respond to misuse.",
        ],
      },
      {
        title: "AI Companion",
        paragraphs: [
          "AI responses may be incomplete, inaccurate, too general, or unsuitable for your circumstances.",
          "The AI companion is not a therapist, clinician, crisis responder, lawyer, or emergency service.",
        ],
      },
      {
        title: "Liability and Law",
        paragraphs: [
          "To the extent permitted by law, Sage is provided on an as-is and as-available basis.",
          "Unless mandatory consumer law requires otherwise, these terms are governed by the laws of Kenya.",
        ],
      },
    ],
  },
  privacy: {
    slug: "privacy",
    title: "Privacy Policy",
    updatedAt: "April 24, 2026",
    intro:
      "This policy explains what Sage processes, where it is stored, and how privacy is handled for local records and optional AI use.",
    sections: [
      {
        title: "Data We Process",
        paragraphs: [
          "Depending on how you use Sage, this may include account data, profile information, mood check-ins, journal entries, sleep entries, routine preferences, and AI conversation text.",
          "Some content entered into Sage may amount to sensitive personal data, including wellbeing or mental-state information.",
        ],
      },
      {
        title: "Where Data Is Stored",
        paragraphs: [
          "Journals, check-ins, sleep entries, profile media, and local chat history are stored in private app storage on the device.",
          "Audio journals are stored only in app-private local storage and are not automatically uploaded for cloud backup.",
        ],
      },
      {
        title: "AI Processing",
        paragraphs: [
          "If you choose to use the AI companion, the message you send and limited recent conversation context may be transmitted to Sage's server-side AI pipeline to generate a response.",
          "If you do not want that network processing, do not use the AI companion feature.",
        ],
      },
      {
        title: "Legal Basis and Rights",
        paragraphs: [
          "Processing may rely on consent, contract necessity, legitimate interests where allowed by law, and legal obligations.",
          "Subject to applicable law, you may have rights to access, correct, delete, object, restrict, or request portability of your personal data.",
        ],
      },
      {
        title: "Kenya and International Use",
        paragraphs: [
          "For users in Kenya, this policy is designed with the Data Protection Act, 2019 in mind.",
          "For users in other regions, Sage is intended to align with common privacy principles such as transparency, purpose limitation, minimization, retention limits, and security.",
        ],
      },
    ],
  },
  "ai-disclaimer": {
    slug: "ai-disclaimer",
    title: "AI & Wellness Disclaimer",
    updatedAt: "April 24, 2026",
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
    ],
  },
};

export const LEGAL_DOCUMENT_LIST = [
  LEGAL_DOCUMENTS.terms,
  LEGAL_DOCUMENTS.privacy,
  LEGAL_DOCUMENTS["ai-disclaimer"],
];
