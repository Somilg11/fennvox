import type { MetadataRoute } from "next";
import { SITE_DESCRIPTION, SITE_NAME } from "@/lib/site";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: SITE_NAME,
    short_name: SITE_NAME,
    description: SITE_DESCRIPTION,
    start_url: "/playground",
    display: "standalone",
    background_color: "#0d0d0f",
    theme_color: "#101010",
    icons: [
      { src: "/brand/apple-touch-mark.png", sizes: "180x180", type: "image/png" },
      { src: "/brand/fennvox-mark.png", sizes: "512x512", type: "image/png" },
    ],
  };
}
