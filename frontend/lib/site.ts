/** Public identity used by metadata, the sitemap and social previews. */
export const SITE_URL = new URL(
  process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000",
);
export const SITE_NAME = "Fennvox";
export const SITE_TITLE = "Fennvox | Voice helpdesk for factory and warehouse workers";
export const SITE_DESCRIPTION =
  "Workers open a link and say which machine is broken, in Hindi, English or both. Fennvox checks the machine, raises one clear ticket and shows it on a shared board.";
