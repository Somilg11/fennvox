/** Browser policy for every page.
 * Scripts keep 'unsafe-inline' because these pages are prerendered: a nonce would force each
 * request to render dynamically. Origins, framing, plugins and form targets stay restricted.
 */
export function securityHeaders({ api, site, development = false } = {}) {
  const backend = new URL(api || "http://localhost:8000");
  const page = new URL(site || "http://localhost:3000");
  // Safari does not treat 'self' as covering WebSocket URLs, so name both socket origins.
  const socket = (url) => url.origin.replace(/^http/, "ws");
  const policy = {
    "default-src": ["'self'"],
    "script-src": [
      "'self'",
      "'unsafe-inline'",
      ...(development ? ["'unsafe-eval'"] : []),
    ],
    "style-src": ["'self'", "'unsafe-inline'"],
    "img-src": ["'self'", "data:", "blob:"],
    "font-src": ["'self'", "data:"],
    "connect-src": ["'self'", backend.origin, socket(backend), socket(page)],
    "media-src": ["'self'", "blob:"],
    "worker-src": ["'self'", "blob:"],
    "object-src": ["'none'"],
    "base-uri": ["'self'"],
    "form-action": ["'self'"],
    "frame-ancestors": ["'none'"],
  };
  return [
    {
      key: "Content-Security-Policy",
      value: Object.entries(policy)
        .map(([name, values]) => `${name} ${values.join(" ")}`)
        .join("; "),
    },
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "X-Frame-Options", value: "DENY" },
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
    {
      key: "Permissions-Policy",
      value: "microphone=(self), camera=(), geolocation=(), payment=(), usb=()",
    },
    // Browsers ignore this over plain HTTP, so local development is unaffected.
    ...(page.protocol === "https:"
      ? [{ key: "Strict-Transport-Security", value: "max-age=31536000" }]
      : []),
  ];
}
