export type AspectFormat = "16:9" | "9:16" | "4:5" | "1:1";

export type ServiceSlug =
  | "reels-shorts"
  | "youtube-editing"
  | "product-ads"
  | "social-ads"
  | "brand-films"
  | "podcast-repurposing"
  | "motion-graphics"
  | "ai-assisted-video"
  | "short-film-editing";

export interface HeroFrameBeat {
  id: string;
  timecode: string;
  label: string;
  image: string;
  loopVideo: string;
  seekSeconds: number;
}

export interface StudyProject {
  slug: string;
  title: string;
  shortTitle: string;
  subtitle: string;
  categoryLabel: string;
  serviceSlugs: ServiceSlug[];
  status: "Concept / Studio Study" | "Client Commission";
  aspectRatio: AspectFormat;
  durationLabel: string;
  timecode: string;
  focalPoint: string;
  poster: string;
  posterAlt: string;
  previewVideo: string;
  fullVideo: string;
  captionsUrl: string;
  objective: string;
  challenge: string;
  editApproach: string;
  deliverables: string[];
  techniques: string[];
  toolsUsed: string[];
  creditLabel: string;
  featuredOrder: number;
}

export const HERO_AMBIENT_LOOP = "/media/videos/hero-ambient-loop.mp4";

export const HERO_ROTATING_DISCIPLINES = [
  "Reels & Shorts",
  "YouTube Long-Form",
  "Product Ads",
  "Brand Films",
  "Podcast Clips",
  "Motion & VFX",
] as const;

export const HERO_SEQUENCE_BEATS: HeroFrameBeat[] = [
  {
    id: "beat-01",
    timecode: "00:00:00:00",
    label: "Cinema Optics",
    image: "/media/editor-hero-desktop.webp",
    loopVideo: "/media/videos/hero-ambient-loop.mp4",
    seekSeconds: 0,
  },
  {
    id: "beat-02",
    timecode: "00:00:05:00",
    label: "Color Bay",
    image: "/media/editor-beat-02-scopes.webp",
    loopVideo: "/media/videos/editing-bay-loop.mp4",
    seekSeconds: 5,
  },
  {
    id: "beat-03",
    timecode: "00:00:10:00",
    label: "Cut Console",
    image: "/media/editor-switcher-169.webp",
    loopVideo: "/media/videos/multi-format-loop.mp4",
    seekSeconds: 10,
  },
];

export const SHOWREEL_MEDIA = {
  title: "Atideto Post-Production Reel",
  status: "Concept / Studio Study",
  durationLabel: "00:32",
  poster: "/media/editor-hero-desktop.webp",
  previewVideo: "/media/videos/hero-ambient-loop.mp4",
  fullVideo: "/media/videos/showreel-master.mp4",
  captionsUrl: "/media/captions/showreel.vtt",
};

export const STUDIO_PROJECTS: StudyProject[] = [
  {
    slug: "cinema-brand-cut",
    title: "Cinema Brand Cut",
    shortTitle: "Brand Film",
    subtitle: "Controlled pacing and Rec.709 grading for brand launches.",
    categoryLabel: "Brand Films",
    serviceSlugs: ["brand-films"],
    status: "Concept / Studio Study",
    aspectRatio: "16:9",
    durationLabel: "00:06",
    timecode: "00:00:00:00",
    focalPoint: "55% 45%",
    poster: "/media/editor-hero-desktop.webp",
    posterAlt: "Matte-black anamorphic cinema prime lens in a dark grading bay",
    previewVideo: "/media/videos/cinema-brand-loop.mp4",
    fullVideo: "/media/videos/cinema-brand-master.mp4",
    captionsUrl: "/media/captions/cinema-brand.vtt",
    objective: "Set a crisp cinematic pace with clean contrast.",
    challenge: "Keep dark shadows rich without crushing lens texture.",
    editApproach: "Balanced log contrast curves with deliberate slow cuts.",
    deliverables: ["16:9 Master", "30s & 15s Cutdowns"],
    techniques: ["Rec.709 Grade", "J/L Dialogue Flow"],
    toolsUsed: ["Adobe Premiere Pro", "DaVinci Resolve"],
    creditLabel: "Atideto Studio Study",
    featuredOrder: 1,
  },
  {
    slug: "editing-bay-pacing",
    title: "Long-Form Edit & Grade",
    shortTitle: "YouTube Edit",
    subtitle: "Timeline rhythm, RGB scope balancing, and clean retention flow.",
    categoryLabel: "YouTube & AI Post",
    serviceSlugs: ["youtube-editing", "ai-assisted-video"],
    status: "Concept / Studio Study",
    aspectRatio: "16:9",
    durationLabel: "00:06",
    timecode: "00:00:05:00",
    focalPoint: "42% 45%",
    poster: "/media/editor-beat-02-scopes.webp",
    posterAlt: "Video editor working at a dark color grading workstation showing RGB scopes and timeline",
    previewVideo: "/media/videos/editing-bay-loop.mp4",
    fullVideo: "/media/videos/editing-bay-master.mp4",
    captionsUrl: "/media/captions/editing-bay.vtt",
    objective: "Hold viewer watch-time across longer episodes.",
    challenge: "Trim dead air while keeping natural delivery.",
    editApproach: "Paired tighter timeline cuts with scope-balanced color.",
    deliverables: ["16:9 4K/1080p", "Chapter Markers"],
    techniques: ["Story Pacing", "RGB Scope Match"],
    toolsUsed: ["Adobe Premiere Pro", "DaVinci Resolve"],
    creditLabel: "Atideto Studio Study",
    featuredOrder: 2,
  },
  {
    slug: "multi-format-ads",
    title: "Reels & Social Cutdowns",
    shortTitle: "Social Ads",
    subtitle: "Fast hook pacing adapted for Reels, Shorts, and paid feeds.",
    categoryLabel: "Reels & Social Ads",
    serviceSlugs: ["reels-shorts", "social-ads"],
    status: "Concept / Studio Study",
    aspectRatio: "16:9",
    durationLabel: "00:06",
    timecode: "00:00:10:00",
    focalPoint: "50% 50%",
    poster: "/media/editor-switcher-169.webp",
    posterAlt: "Broadcast video switcher console with lit multi-source editing buttons",
    previewVideo: "/media/videos/multi-format-loop.mp4",
    fullVideo: "/media/videos/multi-format-master.mp4",
    captionsUrl: "/media/captions/multi-format.vtt",
    objective: "Build rapid opening hooks for sound-off scrolling.",
    challenge: "Keep captions legible across multiple ad ratios.",
    editApproach: "Cut tight A/B hook variants for 9:16, 4:5, and 16:9.",
    deliverables: ["9:16 / 4:5 / 16:9 Cuts", "SRT & Burned Captions"],
    techniques: ["2-Second Hooks", "Safe-Zone Captions"],
    toolsUsed: ["Adobe Premiere Pro", "Adobe After Effects"],
    creditLabel: "Atideto Studio Study",
    featuredOrder: 3,
  },
  {
    slug: "product-optic-grade",
    title: "Product Optic Ad",
    shortTitle: "Product Ads",
    subtitle: "Crisp specular detail and clean commercial focus.",
    categoryLabel: "Product & E-Commerce",
    serviceSlugs: ["product-ads"],
    status: "Concept / Studio Study",
    aspectRatio: "16:9",
    durationLabel: "00:06",
    timecode: "00:00:15:00",
    focalPoint: "50% 45%",
    poster: "/media/lens-optic-169.webp",
    posterAlt: "Black studio zoom lens isolated against a clean dark background",
    previewVideo: "/media/videos/product-optic-loop.mp4",
    fullVideo: "/media/videos/product-optic-master.mp4",
    captionsUrl: "/media/captions/product-optic.vtt",
    objective: "Highlight surface detail for product launches.",
    challenge: "Avoid clipped glass reflections on dark backdrops.",
    editApproach: "Controlled micro-contrast curves and smooth zooms.",
    deliverables: ["4:5 & 1:1 Paid Cuts", "Product Loop"],
    techniques: ["Specular Control", "Clean Framing"],
    toolsUsed: ["DaVinci Resolve", "Adobe Photoshop"],
    creditLabel: "Atideto Studio Study",
    featuredOrder: 4,
  },
  {
    slug: "podcast-studio-mix",
    title: "Podcast & Clip Mix",
    shortTitle: "Podcasts",
    subtitle: "Multi-cam speaker switching, vocal polish, and clip exports.",
    categoryLabel: "Podcast & Repurposing",
    serviceSlugs: ["podcast-repurposing", "youtube-editing"],
    status: "Concept / Studio Study",
    aspectRatio: "16:9",
    durationLabel: "00:06",
    timecode: "00:00:20:00",
    focalPoint: "50% 50%",
    poster: "/media/podcast-studio-169.webp",
    posterAlt: "Walnut acoustic podcast studio with twin broadcast microphones and cobalt light strip",
    previewVideo: "/media/videos/podcast-studio-loop.mp4",
    fullVideo: "/media/videos/podcast-studio-master.mp4",
    captionsUrl: "/media/captions/podcast-studio.vtt",
    objective: "Turn full episodes into polished weekly clips.",
    challenge: "Clean room noise while keeping natural dialogue.",
    editApproach: "Applied vocal EQ, loudness matching, and clean cuts.",
    deliverables: ["Full Episode", "Vertical Clips", "Audio Master"],
    techniques: ["Multi-Cam Switch", "Vocal EQ"],
    toolsUsed: ["Adobe Premiere Pro", "Adobe Audition"],
    creditLabel: "Atideto Studio Study",
    featuredOrder: 5,
  },
  {
    slug: "prism-optical",
    title: "Optical Depth & VFX",
    shortTitle: "Motion & VFX",
    subtitle: "Alpha matting, parallax plates, and clean title motion.",
    categoryLabel: "Motion & VFX",
    serviceSlugs: ["motion-graphics", "ai-assisted-video"],
    status: "Concept / Studio Study",
    aspectRatio: "16:9",
    durationLabel: "00:10",
    timecode: "00:00:25:00",
    focalPoint: "55% 48%",
    poster: "/media/vanguard-composite.webp",
    posterAlt: "Anodized cinema lens ring and refractive cobalt prism against dark studio beam",
    previewVideo: "/media/videos/prism-loop.mp4",
    fullVideo: "/media/videos/prism-master.mp4",
    captionsUrl: "/media/captions/prism.vtt",
    objective: "Show clean layer separation and optical depth.",
    challenge: "Isolate dark metallic edges with zero halos.",
    editApproach: "Combined clean alpha mattes with subtle depth motion.",
    deliverables: ["Motion Title Pass", "Alpha Layer Files"],
    techniques: ["Matte Cleanup", "2.5D Parallax"],
    toolsUsed: ["Adobe After Effects", "Blender", "Adobe Photoshop"],
    creditLabel: "Atideto Studio Study",
    featuredOrder: 6,
  },
];
