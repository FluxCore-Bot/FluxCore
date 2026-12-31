import type { TFunction } from "i18next";
import type { WelcomeImageSettings } from "../hooks/useWelcome";

export function createDefaultWelcomeImage(t: TFunction<"welcome">): WelcomeImageSettings {
  return {
    template: "starter",
    background: { type: "color", color: "#1a1a2e" },
    overlay: { enabled: true, color: "#000000", opacity: 0.5 },
    avatar: { shape: "circle", borderColor: "#a3a6ff", borderWidth: 4, glowEnabled: false, glowColor: "#a3a6ff" },
    title: { font: "SpaceGrotesk", color: "#ffffff", size: 36 },
    subtitle: { font: "Inter", color: "#a3a6ff", size: 20, text: t("defaults.welcomeSubtitle") },
    accentColor: "#a3a6ff",
    sendMode: "with",
  };
}

export function createDefaultFarewellImage(t: TFunction<"welcome">): WelcomeImageSettings {
  return {
    ...createDefaultWelcomeImage(t),
    subtitle: { font: "Inter", color: "#6b7280", size: 20, text: t("defaults.farewellSubtitle") },
    accentColor: "#6b7280",
  };
}
