import type { Viewport } from "next";
export const viewport: Viewport = {themeColor:"#ffffff", colorScheme:"light"};
import { LandingExperience } from "@/components/landing-experience";
export default function Landing() {
  return <LandingExperience />;
}
