import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";

/** The workspace is not disallowed: crawlers must fetch it to see its noindex rule. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/" },
    sitemap: new URL("/sitemap.xml", SITE_URL).href,
  };
}
