/** Showcase views. Set by FENNVOX_DEVELOPER_MODE in the root .env; the server enforces it too. */
export const DEVELOPER_MODE = process.env.NEXT_PUBLIC_DEVELOPER_MODE === "true";
/** A public demo: no new companies, and a viewer account on the sign-in page. Set by FENNVOX_DEMO_MODE. */
export const DEMO_MODE = process.env.NEXT_PUBLIC_DEMO_MODE === "true";
