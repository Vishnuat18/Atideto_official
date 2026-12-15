import type { Metadata } from "next";
import { ToolsWorkflowClient } from "@/components/ToolsWorkflowClient";
import {
  buildBreadcrumbJsonLd,
  buildPageMetadata,
  buildWebPageJsonLd,
  serializeJsonLd,
} from "@/lib/seo";

const WORKFLOW_DESCRIPTION =
  "Post-production software stack and six-stage editing delivery pipeline by Atideto Technologies: Adobe Premiere Pro, DaVinci Resolve, After Effects, Audition, Photoshop, and Blender.";

export const metadata: Metadata = buildPageMetadata({
  title: "Tools & Workflow",
  description: WORKFLOW_DESCRIPTION,
  path: "/workflow",
  image: "/media/editor-beat-02-scopes.webp",
  imageWidth: 1280,
  imageHeight: 720,
  imageAlt: "Video editing and color grading workstation with RGB scopes",
});

export default function WorkflowPage() {
  const pageJsonLd = buildWebPageJsonLd({
    type: "WebPage",
    path: "/workflow",
    name: "Tools & Workflow",
    description: WORKFLOW_DESCRIPTION,
  });
  const breadcrumbJsonLd = buildBreadcrumbJsonLd([
    { name: "Home", path: "/" },
    { name: "Workflow", path: "/workflow" },
  ]);

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(pageJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(breadcrumbJsonLd) }}
      />
      <ToolsWorkflowClient />
    </>
  );
}
