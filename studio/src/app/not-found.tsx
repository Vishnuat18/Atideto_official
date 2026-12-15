import Link from "next/link";

export default function NotFound() {
  return (
    <section className="container" style={{ paddingBlock: "clamp(88px, 12vw, 160px)" }}>
      <p className="type-mono" style={{ color: "var(--accent-bright)", marginBottom: "14px" }}>
        TIMECODE 404 · FRAME NOT FOUND
      </p>
      <h1 className="type-hero" style={{ margin: "0 0 20px" }}>
        Missing reel slate.
      </h1>
      <p className="type-lead" style={{ maxWidth: "560px", marginBottom: "32px" }}>
        The requested cut or study route does not exist in this screening index. Return to the main room or browse available studio studies.
      </p>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "14px" }}>
        <Link href="/" className="btn-primary">
          Return to Screening Room
        </Link>
        <Link href="/work" className="btn-ghost">
          Browse Studio Work
        </Link>
      </div>
    </section>
  );
}
