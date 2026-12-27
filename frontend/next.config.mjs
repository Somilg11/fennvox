import { securityHeaders } from "./lib/security-headers.mjs";

/** One public address: calls and data pass through this server to the private backend.
 * Next forwards the original Origin and Cookie headers; the backend decides what is allowed.
 */
const backend = "http://127.0.0.1:8000";
const site = process.env.NEXT_PUBLIC_SITE_URL;
const config = {
  poweredByHeader: false,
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
