export type PartnershipId = "project-based" | "ongoing" | "campaign-bulk" | "white-label";

export interface PartnershipModel {
  id: PartnershipId;
  index: string;
  name: string;
  description: string;
  bestFor: string;
  collaborationDetails: string[];
  ctaLabel: string;
  published: boolean;
}

/**
 * Canonical engagement models (Single source of truth for /partnership and /contact).
 * Note: Weekly and monthly options are consolidated into "ongoing".
 * "Dedicated editing support" (reserved staffing allocation) is intentionally omitted
 * until operationally confirmed as distinct from ongoing support.
 */
export const PARTNERSHIP_MODELS: PartnershipModel[] = [
  {
    id: "project-based",
    index: "01",
    name: "Project-based editing",
    description:
      "For a defined video or project with a specific brief, scope and delivery schedule.",
    bestFor: "Businesses, creators and teams with a one-time editing requirement.",
    collaborationDetails: [
      "Agree the project brief and deliverables before editing begins.",
      "Define review and delivery milestones for that project.",
    ],
    ctaLabel: "Discuss a project",
    published: true,
  },
  {
    id: "ongoing",
    index: "02",
    name: "Ongoing editing partnership",
    description:
      "Recurring editing support for a regular content schedule, with weekly or monthly requirements agreed together.",
    bestFor: "Creators, brands and teams publishing content consistently.",
    collaborationDetails: [
      "Agree the expected volume, cadence and review process.",
      "Maintain an agreed editing style and organized handoff across projects.",
    ],
    ctaLabel: "Discuss ongoing editing",
    published: true,
  },
  {
    id: "campaign-bulk",
    index: "03",
    name: "Campaign & bulk editing",
    description:
      "Coordinated editing for multiple videos or creative versions within a defined campaign or batch.",
    bestFor: "Marketing teams, e-commerce businesses and product launches.",
    collaborationDetails: [
      "Plan the batch, formats and delivery milestones together.",
      "Maintain consistent visual treatment and organize approved versions.",
    ],
    ctaLabel: "Discuss a campaign",
    published: true,
  },
  {
    id: "white-label",
    index: "04",
    name: "White-label post-production",
    description:
      "Behind-the-scenes editing support for agencies and production partners, aligned with their agreed client-facing requirements.",
    bestFor: "Digital marketing agencies, production companies and creative studios.",
    collaborationDetails: [
      "Agree brand guidelines, review responsibilities and handoff arrangements.",
      "Establish confidentiality, attribution and publication permissions before work.",
    ],
    ctaLabel: "Discuss an agency partnership",
    published: true,
  },
];

export function isValidPartnershipId(value: string | null | undefined): value is PartnershipId {
  return PARTNERSHIP_MODELS.some((model) => model.published && model.id === value);
}
