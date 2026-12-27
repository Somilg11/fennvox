import { securityHeaders } from "./lib/security-headers.mjs";

/** Fixed loopback target: the browser upgrades on the frontend's own origin.
 * Next forwards the original Origin and Cookie headers; backend admission stays authoritative.
 */
const config = {
  poweredByHeader: false,
  async rewrites() {
    return [{ source: "/ws", destination: "http://127.0.0.1:8000/ws" }];
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: securityHeaders({
          api: process.env.NEXT_PUBLIC_API_URL,
          site: process.env.NEXT_PUBLIC_SITE_URL,
          development: process.env.NODE_ENV === "development",
        }),
      },
    ];
  },
};
export default config;
