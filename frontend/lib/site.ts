/** Public identity used by metadata, the sitemap and social previews. */
export const SITE_URL = new URL(
  process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000",
);
export const SITE_NAME = "Fennvox";
export const SITE_TITLE = "Fennvox | Multilingual voice agents for frontline teams";
export const SITE_DESCRIPTION =
  "Report incidents by voice in English, Hindi or Hinglish. Fennvox checks equipment records, drafts the ticket with evidence, and waits for your confirmation.";
