import type { MetadataRoute } from "next";
import { STUDIO_PROJECTS } from "@/data/projects";
import { SERVICE_OFFERINGS } from "@/data/services";
import { ROUTE_LAST_MODIFIED, VERIFIED_VIDEO_META, absoluteUrl } from "@/lib/seo";

/**
 * Canonical XML sitemap with verified image and primary-page video entries.
 * Uses static verified commit dates rather than `new Date()` per build.
 */
export default function sitemap(): MetadataRoute.Sitemap {
  const entries: MetadataRoute.Sitemap = [
    {
      url: absoluteUrl("/"),
      lastModified: new Date(ROUTE_LAST_MODIFIED["/"]),
      changeFrequency: "weekly",
      priority: 1.0,
      images: [absoluteUrl("/media/editor-hero-desktop.webp")],
    },
    {
      url: absoluteUrl("/work"),
      lastModified: new Date(ROUTE_LAST_MODIFIED["/work"]),
      changeFrequency: "weekly",
      priority: 0.9,
    },
    {
      url: absoluteUrl("/services"),
      lastModified: new Date(ROUTE_LAST_MODIFIED["/services"]),
      changeFrequency: "monthly",
      priority: 0.9,
    },
    {
      url: absoluteUrl("/workflow"),
      lastModified: new Date(ROUTE_LAST_MODIFIED["/workflow"]),
      changeFrequency: "monthly",
      priority: 0.8,
    },
    {
      url: absoluteUrl("/partnership"),
      lastModified: new Date(ROUTE_LAST_MODIFIED["/partnership"]),
      changeFrequency: "monthly",
      priority: 0.8,
    },
    {
      url: absoluteUrl("/about"),
      lastModified: new Date(ROUTE_LAST_MODIFIED["/about"]),
      changeFrequency: "monthly",
      priority: 0.8,
      images: [absoluteUrl("/media/about/about-studio-contact-sheet.webp")],
    },
    {
      url: absoluteUrl("/contact"),
      lastModified: new Date(ROUTE_LAST_MODIFIED["/contact"]),
      changeFrequency: "monthly",
      priority: 0.8,
    },
    {
      url: absoluteUrl("/privacy"),
      lastModified: new Date(ROUTE_LAST_MODIFIED["/privacy"]),
      changeFrequency: "yearly",
      priority: 0.3,
    },
  ];

  // Primary-video watch pages (/work/[slug]) with verified video durations and thumbnails
  for (const project of STUDIO_PROJECTS) {
    const meta = VERIFIED_VIDEO_META[project.slug];
    entries.push({
      url: absoluteUrl(`/work/${project.slug}`),
      lastModified: new Date(meta?.uploadDate || "2026-12-15"),
      changeFrequency: "monthly",
      priority: 0.75,
      images: [absoluteUrl(project.poster)],
      videos: [
        {
          title: project.title,
          thumbnail_loc: absoluteUrl(project.poster),
          description: `${project.subtitle} (${project.status} — ${project.categoryLabel})`,
          content_loc: absoluteUrl(project.fullVideo),
          ...(meta ? { duration: meta.durationSeconds } : {}),
        },
      ],
    });
  }

  for (const service of SERVICE_OFFERINGS) {
    entries.push({
      url: absoluteUrl(`/services/${service.slug}`),
      lastModified: new Date("2026-12-15"),
      changeFrequency: "monthly",
      priority: 0.8,
      images: [absoluteUrl(service.previewImage)],
    });
  }

  return entries;
}
