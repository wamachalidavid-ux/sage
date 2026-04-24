# Sage Compliance Review Notes

Last updated: April 24, 2026

This document is for internal product and release review. It is not a user-facing policy.

## 1. Why This Review Matters

Sage handles journals, mood logs, sleep reflections, profile media, and optional AI chat. Some of that content may amount to sensitive personal data, including mental-health or wellbeing-related information, depending on the wording a user enters and the law that applies.

## 2. Current Product Position

Current app behavior after the privacy refactor:
- journals, check-ins, sleep entries, chat history, and profile data are persisted in app-private local storage;
- profile photos are copied into app-private storage;
- audio journals are stored only in app-private storage;
- Android app-data backup is disabled in app config;
- the AI companion still requires network-based processing when a user chooses to use it.

## 3. Kenya-Specific Review Points

Before public launch in Kenya or to users located in Kenya, confirm the following with counsel:

1. Whether Sage must register as a data controller or processor under the Data Protection Act thresholds.
2. Whether the app's handling of wellbeing and mental-state information amounts to processing of sensitive personal data or health data.
3. Whether the AI companion's off-device processing creates a cross-border transfer risk that requires additional contractual safeguards, express consent wording, or both.
4. Whether local-only storage plus optional AI processing is described accurately enough in user-facing notices.
5. Whether the current disclaimers sufficiently avoid presenting Sage as a regulated health service.

## 4. International Review Points

For broader release, validate:

1. GDPR / UK GDPR legal basis and notice language for AI interactions.
2. Country-specific age-of-consent rules for minors using wellness or AI features.
3. App store policy requirements for health, mental wellbeing, and AI-generated guidance.
4. Whether a separate consent prompt is needed before a user first sends sensitive content to the AI companion.

## 5. Recommended Product Safeguards

Recommended next steps:

1. Add a short in-app privacy notice before first AI use, explaining that AI prompts leave the device to generate a response.
2. Add in-app access to the Terms, Privacy Policy, and Disclaimer.
3. Add a user-facing delete-all-data control covering local records and private media files.
4. Add a clearer retention statement for server-side logs used by optional AI processing.
5. Review whether iOS backup exclusion is also needed for private media and records if a no-backup posture is required there.

## 6. Official Legal Sources Used For Drafting

Kenya:
- Data Protection Act, Kenya Law: https://new.kenyalaw.org/akn/ke/act/2019/24
- Office of the Data Protection Commissioner: https://www.odpc.go.ke/
- Data Protection laws overview, ODPC: https://www.odpc.go.ke/data-protection-laws-kenya/
- Consumer Protection Act, Kenya Law: https://new.kenyalaw.org/akn/ke/act/2012/46/eng%402022-12-31

International:
- GDPR official text, EUR-Lex: https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:32016R0679

Platform / implementation:
- Expo app config reference for `android.allowBackup`: https://docs.expo.dev/versions/latest/config/app/
