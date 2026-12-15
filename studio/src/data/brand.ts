export type ToolIconKey = "film" | "palette" | "sparkles" | "waveform" | "layers" | "box";

export interface StudioTool {
  code: string;
  name: string;
  discipline: string;
  evidenceNote: string;
  studySlug: string;
  iconKey: ToolIconKey;
  accentHex: string;
}

export const ATIDETO_BRAND = {
  name: "Atideto Technologies",
  shortName: "Atideto",
  tagline: "Video editing & post-production.",
  location: "Salem, Tamil Nadu, India",
  email: "atidetotechnologies@gmail.com",
  phone: "+91 6379000598",
  phoneHref: "tel:+916379000598",
  officialSite: "https://www.atideto.in/",
  clientConnectUrl: "https://www.atideto.in/client-connect",
  logoEmblemPath: "/brand/atideto-emblem.webp",
  logoEmblemFallback: "/brand/atideto-emblem.png",
  wordmarkPath: "/brand/atideto-wordmark.webp",
  socialLinks: [
    { label: "atideto.in", href: "https://www.atideto.in/" },
    { label: "Client Connect", href: "https://www.atideto.in/client-connect" },
  ],
  confirmedTools: [
    {
      code: "Pr",
      name: "Adobe Premiere Pro",
      discipline: "Cutting & Pacing",
      evidenceNote: "Timeline edits, multi-cam switching, and hook pacing.",
      studySlug: "editing-bay-pacing",
      iconKey: "film",
      accentHex: "#6ea4ff",
    },
    {
      code: "Dr",
      name: "DaVinci Resolve",
      discipline: "Color Grading",
      evidenceNote: "Log balancing, contrast curves, and Rec.709 delivery.",
      studySlug: "cinema-brand-cut",
      iconKey: "palette",
      accentHex: "#2ea8ff",
    },
    {
      code: "Ae",
      name: "Adobe After Effects",
      discipline: "Motion & VFX",
      evidenceNote: "Kinetic titles, tracking, and matte compositing.",
      studySlug: "prism-optical",
      iconKey: "sparkles",
      accentHex: "#6ea4ff",
    },
    {
      code: "Au",
      name: "Adobe Audition",
      discipline: "Audio Mix",
      evidenceNote: "Noise cleanup, vocal EQ, and loudness leveling.",
      studySlug: "podcast-studio-mix",
      iconKey: "waveform",
      accentHex: "#2ea8ff",
    },
    {
      code: "Ps",
      name: "Adobe Photoshop",
      discipline: "Plate Prep",
      evidenceNote: "Clean plates, frames, and product retouching.",
      studySlug: "product-optic-grade",
      iconKey: "layers",
      accentHex: "#6ea4ff",
    },
    {
      code: "Bl",
      name: "Blender",
      discipline: "3D & Depth",
      evidenceNote: "Camera projection and optical depth pre-viz.",
      studySlug: "prism-optical",
      iconKey: "box",
      accentHex: "#2ea8ff",
    },
  ] satisfies StudioTool[],
} as const;
