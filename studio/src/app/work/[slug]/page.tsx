import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowRight, ArrowUpRight } from "lucide-react";
import { STUDIO_PROJECTS } from "@/data/projects";
import { VideoPlayer } from "@/components/VideoPlayer";
import {
  buildBreadcrumbJsonLd,
  buildPageMetadata,
  buildVideoObjectJsonLd,
  serializeJsonLd,
} from "@/lib/seo";

export function generateStaticParams() {
  return STUDIO_PROJECTS.map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const project = STUDIO_PROJECTS.find((p) => p.slug === slug);
  if (!project) return { title: "Study Not Found" };

  return buildPageMetadata({
    title: project.title,
    description: `${project.subtitle} (${project.status} — ${project.categoryLabel})`,
    path: `/work/${project.slug}`,
    image: project.poster,
    imageWidth: project.slug === "cinema-brand-cut" ? 1600 : 1280,
    imageHeight: project.slug === "cinema-brand-cut" ? 900 : 720,
    imageAlt: project.posterAlt,
    type: "article",
  });
}

export default async function ProjectDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const index = STUDIO_PROJECTS.findIndex((p) => p.slug === slug);
  if (index === -1) notFound();

  const project = STUDIO_PROJECTS[index];
  const nextProject = STUDIO_PROJECTS[(index + 1) % STUDIO_PROJECTS.length];

  const videoJsonLd = buildVideoObjectJsonLd(project);
  const breadcrumbJsonLd = buildBreadcrumbJsonLd([
    { name: "Home", path: "/" },
    { name: "Work", path: "/work" },
    { name: project.title, path: `/work/${project.slug}` },
  ]);

  return (
    <article className="container" style={{ paddingBlock: "clamp(36px, 5vw, 72px) clamp(72px, 9vw, 128px)" }}>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(videoJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(breadcrumbJsonLd) }}
      />

      <div style={{ marginBottom: "24px" }}>
        <Link href="/work" className="link-cobalt" style={{ minHeight: "36px" }}>
          <ArrowLeft size={16} aria-hidden="true" />
          <span>Back to all studies</span>
        </Link>
      </div>

      <header style={{ marginBottom: "32px", borderBottom: "1px solid var(--border-subtle)", paddingBottom: "24px" }}>
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "12px", marginBottom: "12px" }}>
          <span
            className="type-mono"
            style={{
              padding: "4px 10px",
              background: "rgba(54, 83, 248, 0.16)",
              border: "1px solid rgba(46, 168, 255, 0.45)",
              color: "var(--accent-bright)",
              borderRadius: "var(--radius-frame)",
            }}
          >
            {project.status}
          </span>
          <span className="type-mono" style={{ color: "var(--text-secondary)" }}>
            {project.categoryLabel} · {project.aspectRatio} · {project.durationLabel}
          </span>
        </div>

        <h1 className="type-hero" style={{ margin: "0 0 12px" }}>
          {project.title}
        </h1>
        <p className="type-lead" style={{ maxWidth: "700px", margin: 0 }}>
          {project.subtitle}
        </p>
      </header>

      <div style={{ marginBottom: "clamp(40px, 5vw, 68px)" }}>
        <VideoPlayer
          src={project.fullVideo}
          poster={project.poster}
          captionsUrl={project.captionsUrl}
          title={project.title}
          aspectRatio={project.aspectRatio}
        />
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))",
          gap: "28px",
          paddingBlock: "32px",
          borderTop: "1px solid var(--border-subtle)",
          borderBottom: "1px solid var(--border-subtle)",
        }}
      >
        <div>
          <span className="type-mono" style={{ color: "var(--accent-bright)", display: "block", marginBottom: "8px" }}>
            01 · OBJECTIVE
          </span>
          <p style={{ margin: 0, color: "var(--text-secondary)" }}>{project.objective}</p>
        </div>

        <div>
          <span className="type-mono" style={{ color: "var(--accent-bright)", display: "block", marginBottom: "8px" }}>
            02 · EDITORIAL CHALLENGE
          </span>
          <p style={{ margin: 0, color: "var(--text-secondary)" }}>{project.challenge}</p>
        </div>

        <div>
          <span className="type-mono" style={{ color: "var(--accent-bright)", display: "block", marginBottom: "8px" }}>
            03 · EDITING DECISION
          </span>
          <p style={{ margin: 0, color: "var(--text-secondary)" }}>{project.editApproach}</p>
        </div>
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
          gap: "28px",
          paddingBlock: "36px",
          borderBottom: "1px solid var(--border-subtle)",
        }}
      >
        <div>
          <h2 className="type-mono" style={{ color: "var(--text-muted)", margin: "0 0 12px" }}>
            DELIVERABLES
          </h2>
          <ul style={{ margin: 0, paddingLeft: "18px", color: "var(--text-primary)" }}>
            {project.deliverables.map((d) => (
              <li key={d} style={{ marginBottom: "6px" }}>{d}</li>
            ))}
          </ul>
        </div>

        <div>
          <h2 className="type-mono" style={{ color: "var(--text-muted)", margin: "0 0 12px" }}>
            TECHNIQUES DEMONSTRATED
          </h2>
          <ul style={{ margin: 0, paddingLeft: "18px", color: "var(--text-primary)" }}>
            {project.techniques.map((t) => (
              <li key={t} style={{ marginBottom: "6px" }}>{t}</li>
            ))}
          </ul>
        </div>

        <div>
          <h2 className="type-mono" style={{ color: "var(--text-muted)", margin: "0 0 12px" }}>
            TOOLS USED
          </h2>
          <ul style={{ margin: 0, paddingLeft: "18px", color: "var(--text-primary)" }}>
            {project.toolsUsed.map((tool) => (
              <li key={tool} style={{ marginBottom: "6px" }}>{tool}</li>
            ))}
          </ul>
          <p className="type-mono" style={{ marginTop: "14px", color: "var(--text-muted)" }}>
            {project.creditLabel}
          </p>
        </div>
      </div>

      <div
        style={{
          marginTop: "36px",
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "20px",
        }}
      >
        <Link href="/contact" className="btn-primary">
          <span>Commission a similar edit</span>
          <ArrowUpRight size={17} aria-hidden="true" />
        </Link>

        <Link href={`/work/${nextProject.slug}`} className="link-cobalt">
          <span>Next study: {nextProject.title}</span>
          <ArrowRight size={17} aria-hidden="true" />
        </Link>
      </div>
    </article>
  );
}
