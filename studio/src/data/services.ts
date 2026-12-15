import type { ServiceSlug } from "./projects";

export interface ServiceStyleItem {
  title: string;
  description: string;
  /** Optional link to an existing Work study when relevant (no fake players). */
  projectSlug?: string;
}

export interface ServiceCraftItem {
  title: string;
  description: string;
}

export interface ServiceWorkflowStep {
  step: string;
  title: string;
  description: string;
}

export interface ServiceOffering {
  slug: ServiceSlug;
  index: string;
  title: string;
  shortTag: string;
  summary: string;
  heroHeadline: string;
  heroDescription: string;
  previewImage: string;
  previewAlt: string;
  previewRatio: "16:9" | "9:16" | "4:5";
  mediaIsIllustrative: boolean;
  styles: ServiceStyleItem[];
  craft: ServiceCraftItem[];
  verifiedTools: string[];
  workflow: ServiceWorkflowStep[];
  closingHeadline: string;
  relatedServiceSlugs: ServiceSlug[];
  featuredProjectSlug?: string;
}

/**
 * Canonical 9 Main Services (No duplicates, unique service-specific image per entry).
 * Strictly confirmed studio tools only from ATIDETO_BRAND.confirmedTools.
 */
export const SERVICE_OFFERINGS: ServiceOffering[] = [
  {
    slug: "reels-shorts",
    index: "01",
    title: "Reels & Short-Form Editing",
    shortTag: "9:16 Vertical",
    summary: "Short-form edits shaped around clear hooks, pacing and mobile storytelling.",
    heroHeadline: "Make every second count.",
    heroDescription:
      "Short-form edits for creators and brands, shaped around clear hooks, engaging pacing and platform-ready storytelling.",
    previewImage: "/media/service-reels-169.webp",
    previewAlt: "Vertical smartphone mounted on a matte-black studio rig with cobalt rim light",
    previewRatio: "16:9",
    mediaIsIllustrative: true,
    styles: [
      {
        title: "Talking-head",
        description: "Refine spoken content with readable captions, precise cuts and relevant visual support.",
        projectSlug: "multi-format-ads",
      },
      {
        title: "High-retention",
        description: "Build an engaging opening and purposeful pacing around the strongest moments.",
      },
      {
        title: "Cinematic lifestyle",
        description: "Tell a compact visual story with coherent color, framing and sound.",
      },
      {
        title: "Motion-led",
        description: "Use animated text and graphics to clarify or emphasize key ideas.",
      },
      {
        title: "Product-focused shorts",
        description: "Highlight a product or feature in a concise vertical edit.",
      },
    ],
    craft: [
      { title: "Hook structure", description: "Opening frames built to anchor attention immediately." },
      { title: "Rhythm and pacing", description: "Tight visual timing matched to speech and sound cues." },
      { title: "Caption design", description: "High-contrast typography placed inside mobile safe areas." },
      { title: "Audio clarity", description: "Clean dialogue balance for mobile speakers and headphones." },
      { title: "Vertical safe-area framing", description: "Subjects positioned cleanly away from app overlays." },
    ],
    verifiedTools: ["Adobe Premiere Pro", "Adobe After Effects", "DaVinci Resolve"],
    workflow: [
      { step: "01", title: "Share footage", description: "Send raw clips, target platform and style references." },
      { step: "02", title: "Agree style", description: "Confirm the hook direction, captions and visual pacing." },
      { step: "03", title: "Edit & polish", description: "Cut, caption and balance color and audio cleanly." },
      { step: "04", title: "Review & export", description: "Review notes and deliver the agreed vertical formats." },
    ],
    closingHeadline: "Turn your footage into a stronger short.",
    relatedServiceSlugs: ["youtube-editing", "podcast-repurposing", "social-ads"],
    featuredProjectSlug: "multi-format-ads",
  },
  {
    slug: "youtube-editing",
    index: "02",
    title: "YouTube & Long-Form Editing",
    shortTag: "Long-Form",
    summary: "Well-paced creator videos, tutorials, video essays and documentary edits.",
    heroHeadline: "Give the story its rhythm.",
    heroDescription:
      "Long-form edits that organize footage into clear, well-paced stories, from creator videos to educational and documentary-style content.",
    previewImage: "/media/editor-beat-02-scopes.webp",
    previewAlt: "Video editor in a dark grading bay viewing RGB scopes and a long-form timeline",
    previewRatio: "16:9",
    mediaIsIllustrative: false,
    styles: [
      {
        title: "Creator and vlog",
        description: "Structure everyday footage into a coherent and natural viewing experience.",
        projectSlug: "editing-bay-pacing",
      },
      {
        title: "Educational",
        description: "Make explanations easier to follow with purposeful graphics and visual cues.",
      },
      {
        title: "Documentary-style",
        description: "Build narrative progression from interviews, B-roll and supporting footage.",
      },
      {
        title: "Faceless / voiceover-led",
        description: "Pair authorized visuals with narration and well-timed cuts.",
      },
      {
        title: "Video essays",
        description: "Shape longer ideas around clear sections and visual evidence.",
      },
    ],
    craft: [
      { title: "Narrative structure", description: "Clear acts and transitions across longer runtimes." },
      { title: "Continuity", description: "Seamless cut progression between angles and sequences." },
      { title: "B-roll selection", description: "Visual cutaways that reinforce spoken explanations." },
      { title: "Audio consistency", description: "Even voice levels and subtle sound transitions." },
      { title: "Chapter pacing", description: "Balanced energy between key sections of the episode." },
    ],
    verifiedTools: ["Adobe Premiere Pro", "DaVinci Resolve", "Adobe After Effects", "Adobe Audition"],
    workflow: [
      { step: "01", title: "Receive material", description: "Share raw footage, script or episode outline." },
      { step: "02", title: "Set structure", description: "Align on narrative flow and visual references." },
      { step: "03", title: "Assemble & refine", description: "Build the full cut, graphics and audio mix." },
      { step: "04", title: "Review & deliver", description: "Address notes and export the agreed master." },
    ],
    closingHeadline: "Make the next episode worth watching.",
    relatedServiceSlugs: ["reels-shorts", "podcast-repurposing", "motion-graphics"],
    featuredProjectSlug: "editing-bay-pacing",
  },
  {
    slug: "product-ads",
    index: "03",
    title: "Product & E-commerce Videos",
    shortTag: "Product",
    summary: "Clear product showcases, demos and storefront edits built around detail.",
    heroHeadline: "Put the product in focus.",
    heroDescription:
      "Product edits that turn features, details and use cases into clear visual stories for online stores and campaigns.",
    previewImage: "/media/lens-optic-169.webp",
    previewAlt: "Black studio commercial camera lens lit on a clean dark surface",
    previewRatio: "16:9",
    mediaIsIllustrative: true,
    styles: [
      {
        title: "Product showcase",
        description: "Emphasize materials, form and key features using approved product footage.",
        projectSlug: "product-optic-grade",
      },
      {
        title: "Demonstration",
        description: "Show how the product works through clear, ordered visual steps.",
      },
      {
        title: "Lifestyle product",
        description: "Place the product in a relevant use context through purposeful editing.",
      },
      {
        title: "Launch video",
        description: "Build a concise reveal around the product's defining qualities.",
      },
      {
        title: "E-commerce listing",
        description: "Adapt the edit to the agreed marketplace or storefront requirements.",
      },
    ],
    craft: [
      { title: "Product shot sequencing", description: "Ordered reveals leading from form to practical detail." },
      { title: "Detail emphasis", description: "Controlled micro-contrast highlighting texture and finish." },
      { title: "Color consistency", description: "Accurate tones matched closely to the actual product." },
      { title: "Graphic callouts", description: "Minimal labels that clarify key features cleanly." },
      { title: "Format adaptation", description: "Tailored framing for storefronts and social feeds." },
    ],
    verifiedTools: ["Adobe Premiere Pro", "Adobe After Effects", "DaVinci Resolve", "Adobe Photoshop"],
    workflow: [
      { step: "01", title: "Share product assets", description: "Provide product footage and approved claims." },
      { step: "02", title: "Prioritize features", description: "Confirm key angles, order and visual tone." },
      { step: "03", title: "Edit & grade", description: "Assemble shots, balance color and add callouts." },
      { step: "04", title: "Review & export", description: "Finalize edits in the agreed storefront ratios." },
    ],
    closingHeadline: "Show what makes your product different.",
    relatedServiceSlugs: ["social-ads", "motion-graphics", "brand-films"],
    featuredProjectSlug: "product-optic-grade",
  },
  {
    slug: "social-ads",
    index: "04",
    title: "Social Media Advertisements",
    shortTag: "Paid Social",
    summary: "Campaign-ready direct-response, UGC and multi-version ad creatives.",
    heroHeadline: "Make the message land.",
    heroDescription:
      "Campaign-ready edits that communicate the offer clearly and adapt creative treatments to the intended audience and placement.",
    previewImage: "/media/editor-switcher-169.webp",
    previewAlt: "Broadcast video switcher console with lit multi-source editing controls",
    previewRatio: "16:9",
    mediaIsIllustrative: true,
    styles: [
      {
        title: "Direct-response",
        description: "Build a clear sequence from opening message to offer and call to action.",
        projectSlug: "multi-format-ads",
      },
      {
        title: "UGC-style",
        description: "Edit authentic supplied creator footage into concise, platform-native ads.",
      },
      {
        title: "Brand campaign",
        description: "Maintain a consistent campaign identity across approved video versions.",
      },
      {
        title: "Creative variations",
        description: "Develop agreed alternative hooks, cuts or formats from approved assets.",
      },
      {
        title: "Promotional",
        description: "Present launches, events or offers with clear information and timing.",
      },
    ],
    craft: [
      { title: "Hook sequencing", description: "Distinct opening frames engineered for fast feeds." },
      { title: "Messaging hierarchy", description: "Clear separation between headline, benefit and offer." },
      { title: "CTA timing", description: "Closing actions paced cleanly for viewer comprehension." },
      { title: "Platform framing", description: "Native composition tailored to each ad placement." },
      { title: "Creative versioning", description: "Organized hook and aspect variations from one edit." },
    ],
    verifiedTools: ["Adobe Premiere Pro", "Adobe After Effects", "Adobe Photoshop"],
    workflow: [
      { step: "01", title: "Receive brief", description: "Share approved claims, offer and source assets." },
      { step: "02", title: "Plan versions", description: "Agree audience, opening hooks and placement ratios." },
      { step: "03", title: "Edit variations", description: "Cut cohesive campaign versions and captions." },
      { step: "04", title: "Deliver placements", description: "Review and export placement-specific ad files." },
    ],
    closingHeadline: "Give your next campaign a clear visual voice.",
    relatedServiceSlugs: ["product-ads", "reels-shorts", "ai-assisted-video"],
    featuredProjectSlug: "multi-format-ads",
  },
  {
    slug: "brand-films",
    index: "05",
    title: "Corporate Video Editing",
    shortTag: "Corporate",
    summary: "Cohesive company stories, executive interviews, testimonials and internal media.",
    heroHeadline: "Tell the story behind the brand.",
    heroDescription:
      "Professional corporate and business films that communicate company identity, people, products and purpose with a coherent visual narrative.",
    previewImage: "/media/editor-hero-desktop.webp",
    previewAlt: "Matte-black anamorphic cinema prime lens against an obsidian grading room backdrop",
    previewRatio: "16:9",
    mediaIsIllustrative: true,
    styles: [
      {
        title: "Brand film",
        description: "Connect supplied visuals and messaging into a cohesive company story.",
        projectSlug: "cinema-brand-cut",
      },
      {
        title: "Corporate introduction",
        description: "Present a company's offering and identity with a clear editorial structure.",
      },
      {
        title: "Interviews",
        description: "Refine spoken contributions with relevant supporting footage and clean audio.",
      },
      {
        title: "Testimonial",
        description: "Edit genuine authorized customer interviews without changing their meaning.",
      },
      {
        title: "Internal communication",
        description: "Make company announcements, training or presentations easy to follow.",
      },
    ],
    craft: [
      { title: "Interview assembly", description: "Clear spoken edits preserving natural tone and accuracy." },
      { title: "Visual continuity", description: "Cohesive shot order pairing B-roll with narration." },
      { title: "Brand consistency", description: "Restrained titles aligned to company guidelines." },
      { title: "Audio mixing", description: "Balanced speech, room tone and subtle background score." },
      { title: "Title treatment", description: "Clean lower-thirds and closing slates." },
    ],
    verifiedTools: ["Adobe Premiere Pro", "DaVinci Resolve", "Adobe After Effects", "Adobe Audition"],
    workflow: [
      { step: "01", title: "Receive guidelines", description: "Collect brand rules, footage and key message." },
      { step: "02", title: "Align narrative", description: "Agree editorial structure and overall tone." },
      { step: "03", title: "Edit interviews", description: "Shape dialogue, visuals, color and sound mix." },
      { step: "04", title: "Stakeholder review", description: "Apply notes and deliver the approved master." },
    ],
    closingHeadline: "Tell your company's story with clarity.",
    relatedServiceSlugs: ["product-ads", "youtube-editing", "motion-graphics"],
    featuredProjectSlug: "cinema-brand-cut",
  },
  {
    slug: "podcast-repurposing",
    index: "06",
    title: "Podcast & Content Repurposing",
    shortTag: "Audio + Clips",
    summary: "Multi-cam episode edits paired with clean highlight clips for social feeds.",
    heroHeadline: "One conversation. More ways to share it.",
    heroDescription:
      "Podcast edits and selected short clips that preserve the conversation while adapting it for different viewing and listening formats.",
    previewImage: "/media/podcast-studio-169.webp",
    previewAlt: "Walnut acoustic podcast studio with twin broadcast microphones and cobalt accent light",
    previewRatio: "16:9",
    mediaIsIllustrative: true,
    styles: [
      {
        title: "Full episode",
        description: "Refine conversation flow and remove agreed distractions while preserving meaning.",
        projectSlug: "podcast-studio-mix",
      },
      {
        title: "Multicamera",
        description: "Coordinate available camera angles to support speakers and context.",
      },
      {
        title: "Highlight clips",
        description: "Select meaningful moments and shape them into self-contained clips.",
      },
      {
        title: "Vertical repurposing",
        description: "Adapt approved highlights for short-form platforms with appropriate framing.",
      },
      {
        title: "Audio-focused",
        description: "Improve voice clarity and listening consistency using supplied recordings.",
      },
    ],
    craft: [
      { title: "Multicamera sync", description: "Clean angle switching tied closely to each speaker." },
      { title: "Dialogue clarity", description: "Noise reduction, EQ and consistent loudness levels." },
      { title: "Clip selection", description: "Strong standalone excerpts lifted accurately in context." },
      { title: "Caption timing", description: "Readable subtitles synced tightly to natural speech." },
      { title: "Framing", description: "Clean speaker crops adapted for horizontal and vertical feeds." },
    ],
    verifiedTools: ["Adobe Premiere Pro", "DaVinci Resolve", "Adobe Audition", "Adobe After Effects"],
    workflow: [
      { step: "01", title: "Send tracks", description: "Share recorded episode video and isolated audio." },
      { step: "02", title: "Set clip criteria", description: "Agree edit style, cuts and clip selection goals." },
      { step: "03", title: "Assemble & mix", description: "Edit the episode, balance voices and cut highlights." },
      { step: "04", title: "Deliver formats", description: "Review and export agreed episode and clip files." },
    ],
    closingHeadline: "Give each conversation a longer life.",
    relatedServiceSlugs: ["reels-shorts", "youtube-editing", "brand-films"],
    featuredProjectSlug: "podcast-studio-mix",
  },
  {
    slug: "motion-graphics",
    index: "07",
    title: "Motion Graphics & Visual Effects",
    shortTag: "Motion & VFX",
    summary: "Kinetic typography, brand motion, explainers and clean optical compositing.",
    heroHeadline: "Go beyond the captured frame.",
    heroDescription:
      "Motion design and compositing that make ideas clearer, strengthen visual identity and enhance approved footage.",
    previewImage: "/media/vanguard-composite.webp",
    previewAlt: "Anodized cinema lens ring beside a refractive cobalt optical prism on a dark backdrop",
    previewRatio: "16:9",
    mediaIsIllustrative: true,
    styles: [
      {
        title: "Kinetic typography",
        description: "Animate text to reinforce the message, timing and visual hierarchy.",
        projectSlug: "prism-optical",
      },
      {
        title: "Brand motion",
        description: "Develop logo, title or graphic movement consistent with approved identity.",
      },
      {
        title: "Explainer graphics",
        description: "Illustrate information with intentional, readable graphic animation.",
      },
      {
        title: "Compositing",
        description: "Combine tracked and masked visual elements into coherent footage.",
      },
      {
        title: "Visual effects",
        description: "Apply agreed enhancements such as screen replacement or cleanup where supported.",
      },
    ],
    craft: [
      { title: "Motion timing & easing", description: "Deliberate acceleration curves matched to edit rhythm." },
      { title: "Keyframing", description: "Smooth controlled movement with clean optical balance." },
      { title: "Masking", description: "Crisp edge isolation without haloing or flicker." },
      { title: "Tracking", description: "Stable planar and point locks across moving shots." },
      { title: "Compositing", description: "Unified lighting and contrast across layered plates." },
    ],
    verifiedTools: ["Adobe After Effects", "Blender", "Adobe Photoshop", "DaVinci Resolve"],
    workflow: [
      { step: "01", title: "Receive artwork", description: "Share the brief, brand assets and source footage." },
      { step: "02", title: "Align concept", description: "Confirm visual direction and motion behavior." },
      { step: "03", title: "Animate & composite", description: "Build graphics, tracks and integrated plates." },
      { step: "04", title: "Review & render", description: "Verify frames and deliver agreed output formats." },
    ],
    closingHeadline: "Make the idea move.",
    relatedServiceSlugs: ["product-ads", "social-ads", "ai-assisted-video"],
    featuredProjectSlug: "prism-optical",
  },
  {
    slug: "ai-assisted-video",
    index: "08",
    title: "AI-Powered Video Production",
    shortTag: "AI-Assisted",
    summary: "Human-directed AI concepts, image-to-video and authorized adaptation.",
    heroHeadline: "New ways to build a visual story.",
    heroDescription:
      "AI-assisted creative workflows for agreed visual concepts, motion assets and video adaptation, combined with human editing and review.",
    previewImage: "/media/service-ai-169.webp",
    previewAlt: "Layered frosted dark glass optical plates refracting cobalt light on an obsidian surface",
    previewRatio: "16:9",
    mediaIsIllustrative: true,
    styles: [
      {
        title: "Concept visualization",
        description: "Develop illustrative visual directions from an approved creative brief.",
      },
      {
        title: "Image-to-video",
        description: "Animate suitable source images into short, clearly scoped motion sequences.",
      },
      {
        title: "AI-assisted advertising",
        description: "Combine approved AI-generated visuals with editing and campaign messaging.",
      },
      {
        title: "Voice & language adaptation",
        description: "Prepare authorized narration, dubbing or subtitle variants where supported.",
      },
      {
        title: "Presenter & lip-sync",
        description: "Adapt authorized presenter material with consent and review when available.",
      },
    ],
    craft: [
      { title: "Visual consistency", description: "Unified lighting, color and tone across scenes." },
      { title: "Art direction", description: "Careful framing guidance before generating plates." },
      { title: "Compositing", description: "Blending assisted elements cleanly into edited timelines." },
      { title: "Human review", description: "Frame checks for artifacts, perspective and clarity." },
      { title: "Consent & rights checks", description: "Clear source permissions and transparent disclosure." },
    ],
    verifiedTools: ["Adobe Premiere Pro", "Adobe After Effects", "Adobe Photoshop", "DaVinci Resolve"],
    workflow: [
      { step: "01", title: "Confirm brief & rights", description: "Agree intended scope, source permissions and AI usage." },
      { step: "02", title: "Select direction", description: "Approve style references and source material." },
      { step: "03", title: "Generate & edit", description: "Produce, integrate and carefully review outputs." },
      { step: "04", title: "Deliver with notes", description: "Export agreed versions with transparent labeling." },
    ],
    closingHeadline: "Explore a new approach to your next video.",
    relatedServiceSlugs: ["motion-graphics", "social-ads", "product-ads"],
  },
  {
    slug: "short-film-editing",
    index: "09",
    title: "Short Film Editing",
    shortTag: "Narrative",
    summary: "Story-first assembly, pacing, sound design and color finishing for short films.",
    heroHeadline: "Shape the story beat by beat.",
    heroDescription:
      "Narrative post-production for independent filmmakers and creative teams, balancing performance pacing, continuity, sound and cinematic color.",
    previewImage: "/media/service-short-film-169.webp",
    previewAlt: "Matte-black 35mm cinema film reel and coiled celluloid strip beside a dark clapperboard edge",
    previewRatio: "16:9",
    mediaIsIllustrative: true,
    styles: [
      {
        title: "Narrative fiction",
        description: "Cut scripted scenes around performance timing, subtext and emotional progression.",
      },
      {
        title: "Short documentary",
        description: "Distill interviews and observational footage into a focused story arc.",
      },
      {
        title: "Festival cut",
        description: "Refine rhythm, picture lock and technical delivery for screening submissions.",
      },
      {
        title: "Trailer & teaser",
        description: "Build intrigue and tonal momentum without revealing key story turns.",
      },
    ],
    craft: [
      { title: "Scene pacing", description: "Holding emotional beats and trimming slack between cuts." },
      { title: "Dialogue & J/L cuts", description: "Natural transitions linking audio across shots." },
      { title: "Continuity control", description: "Consistent eyelines, movement and spatial clarity." },
      { title: "Sound atmosphere", description: "Layered room tone, SFX and dynamic music balance." },
      { title: "Cinematic color finish", description: "Cohesive scene-to-scene mood and contrast matching." },
    ],
    verifiedTools: ["Adobe Premiere Pro", "DaVinci Resolve", "Adobe Audition", "Adobe After Effects"],
    workflow: [
      { step: "01", title: "Receive dailies", description: "Share organized footage, script notes and audio sync." },
      { step: "02", title: "Assembly cut", description: "Build the initial narrative structure from start to finish." },
      { step: "03", title: "Fine cut & finish", description: "Refine pacing, sound design and scene color grade." },
      { step: "04", title: "Picture lock & master", description: "Review final notes and deliver screening masters." },
    ],
    closingHeadline: "Bring your film to final cut.",
    relatedServiceSlugs: ["brand-films", "youtube-editing", "motion-graphics"],
    featuredProjectSlug: "cinema-brand-cut",
  },
];

export function isValidServiceSlug(value: string | null | undefined): value is ServiceSlug {
  return SERVICE_OFFERINGS.some((s) => s.slug === value);
}
