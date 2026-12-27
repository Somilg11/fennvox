import { readFileSync } from "node:fs";
import { securityHeaders } from "./lib/security-headers.mjs";

/** One public address: calls and data pass through this server to the private backend.
 * Next forwards the original Origin and Cookie headers; the backend decides what is allowed.
 */
const backend = "http://127.0.0.1:8000";
const site = process.env.NEXT_PUBLIC_SITE_URL;
/** The backend's own setting decides, so there is one switch. Only this line of .env is used:
 * the other values there are secrets that must never reach the frontend.
 */
function developerMode() {
  let value = process.env.FENNVOX_DEVELOPER_MODE;
  try {
    const file = readFileSync(new URL("../.env", import.meta.url), "utf8");
    value ??= file.match(/^\s*FENNVOX_DEVELOPER_MODE\s*=\s*["']?(\w+)/im)?.[1];
  } catch {
    // No .env file: the default is off.
  }
  return String(/^(1|true|yes|on)$/i.test(value ?? ""));
}
const config = {
  poweredByHeader: false,
  env: { NEXT_PUBLIC_DEVELOPER_MODE: developerMode() },
  // Lets a phone open the development server through its public address.
  allowedDevOrigins: site ? [new URL(site).hostname] : [],
  async rewrites() {
    return [
      { source: "/ws", destination: `${backend}/ws` },
      { source: "/api/:path*", destination: `${backend}/api/:path*` },
    ];
  },
  async redirects() {
    return ["/playground", "/board"].map((source) => ({ source, destination: "/admin", permanent: false }));
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: securityHeaders({
          site,
          development: process.env.NODE_ENV === "development",
        }),
      },
    ];
  },
};
export default config;
