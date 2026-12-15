import type { MetadataRoute } from "next";
import { STUDIO_PROJECTS } from "@/data/projects";
import { SERVICE_OFFERINGS } from "@/data/services";

export default function sitemap(): MetadataRoute.Sitemap {
  const baseUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://www.atideto.in";
  const staticRoutes = [
    "",
    "/work",
    "/services",
    "/workflow",
    "/partnership",
    "/about",
    "/contact",
    "/privacy",
  ];

  const entries: MetadataRoute.Sitemap = staticRoutes.map((route) => ({
    url: `${baseUrl}${route}`,
    lastModified: new Date("2026-12-15"),
    changeFrequency: "weekly",
    priority: route === "" ? 1.0 : 0.8,
  }));

  for (const project of STUDIO_PROJECTS) {
    entries.push({
      url: `${baseUrl}/work/${project.slug}`,
      lastModified: new Date("2026-12-15"),
      changeFrequency: "monthly",
      priority: 0.75,
    });
  }

  for (const service of SERVICE_OFFERINGS) {
    entries.push({
      url: `${baseUrl}/services/${service.slug}`,
      lastModified: new Date("2026-12-15"),
      changeFrequency: "monthly",
      priority: 0.8,
    });
  }

  return entries;
}
