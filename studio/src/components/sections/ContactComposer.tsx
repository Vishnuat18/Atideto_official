"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { ArrowUpRight, Mail, Phone } from "lucide-react";
import { ATIDETO_BRAND } from "@/data/brand";
import { SERVICE_OFFERINGS } from "@/data/services";
import { PARTNERSHIP_MODELS } from "@/data/partnerships";
import styles from "./ContactComposer.module.css";

interface ContactComposerProps {
  compact?: boolean;
  defaultService?: string;
  defaultPartnership?: string;
  headingLevel?: "h1" | "h2";
}

interface FormState {
  name: string;
  email: string;
  company: string;
  service: string;
  partnership: string;
  brief: string;
  referenceUrl: string;
  honeypot: string;
}

export function ContactComposer({
  compact = false,
  defaultService = "",
  defaultPartnership = "",
  headingLevel = "h2",
}: ContactComposerProps) {
  const [form, setForm] = useState<FormState>({
    name: "",
    email: "",
    company: "",
    service: defaultService,
    partnership: defaultPartnership,
    brief: "",
    referenceUrl: "",
    honeypot: "",
  });

  const [errors, setErrors] = useState<Partial<Record<keyof FormState, string>>>({});
  const [submitting, setSubmitting] = useState(false);
  const [serverResponse, setServerResponse] = useState<{
    type: "accepted" | "unconfigured" | "error";
    message: string;
    mailtoHref?: string;
  } | null>(null);

  const publishedModels = PARTNERSHIP_MODELS.filter((m) => m.published);

  function validate(): boolean {
    const nextErrors: Partial<Record<keyof FormState, string>> = {};
    if (!form.name.trim() || form.name.trim().length < 2) {
      nextErrors.name = "Please enter your name.";
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
      nextErrors.email = "Enter a valid business email address.";
    }
    if (!form.brief.trim() || form.brief.trim().length < 12) {
      nextErrors.brief = "Share at least a short sentence about your footage or target format.";
    }
    if (form.referenceUrl.trim() && !/^https?:\/\/.+/i.test(form.referenceUrl.trim())) {
      nextErrors.referenceUrl = "Include http:// or https:// on reference URLs.";
    }
    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setServerResponse(null);
    if (!validate()) return;

    setSubmitting(true);
    try {
      const res = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json();

      if (res.ok && data.delivered === true) {
        setServerResponse({
          type: "accepted",
          message: "Project brief received by Atideto Technologies. We will reply via email.",
        });
        setForm({
          name: "",
          email: "",
          company: "",
          service: defaultService,
          partnership: defaultPartnership,
          brief: "",
          referenceUrl: "",
          honeypot: "",
        });
      } else if (data.mode === "direct-fallback") {
        const serviceLabel =
          SERVICE_OFFERINGS.find((s) => s.slug === form.service)?.title || "Not specified";
        const modelLabel =
          publishedModels.find((m) => m.id === form.partnership)?.name || "Not specified";
        const subject = encodeURIComponent(
          `Editing Brief — ${serviceLabel} (${form.company || form.name})`
        );
        const body = encodeURIComponent(
          `Name: ${form.name}\nEmail: ${form.email}\nCompany: ${form.company || "N/A"}\nService: ${serviceLabel}\nWorking arrangement: ${modelLabel}\nReference: ${form.referenceUrl || "N/A"}\n\nBrief:\n${form.brief}`
        );
        setServerResponse({
          type: "unconfigured",
          message: data.message,
          mailtoHref: `mailto:${ATIDETO_BRAND.email}?subject=${subject}&body=${body}`,
        });
      } else {
        setServerResponse({
          type: "error",
          message: data.message || "Unable to submit brief right now. Please email us directly.",
        });
      }
    } catch {
      setServerResponse({
        type: "error",
        message: `Network request failed. Please send your brief directly to ${ATIDETO_BRAND.email}.`,
      });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className={styles.section} aria-labelledby="closing-contact-heading">
      <div className="container">
        <div className={styles.grid}>
          <div>
            <span className={`type-mono ${styles.kicker}`}>
              {compact ? "03 · CONTACT" : "DIRECT CONTACT"}
            </span>
            {headingLevel === "h1" ? (
              <h1 id="closing-contact-heading" className={`type-hero ${styles.headline}`}>
                Start a project.
              </h1>
            ) : (
              <h2 id="closing-contact-heading" className={`type-hero ${styles.headline}`}>
                Start a project.
              </h2>
            )}
            <p className="type-lead" style={{ maxWidth: "420px", margin: 0 }}>
              Send a brief or footage link. Studio in {ATIDETO_BRAND.location}.
            </p>

            <div className={styles.directChannels}>
              <a href={`mailto:${ATIDETO_BRAND.email}`} className={styles.channelLink}>
                <Mail size={17} style={{ color: "var(--accent-bright)" }} aria-hidden="true" />
                <span>{ATIDETO_BRAND.email}</span>
              </a>
              <a href={ATIDETO_BRAND.phoneHref} className={styles.channelLink}>
                <Phone size={17} style={{ color: "var(--accent-bright)" }} aria-hidden="true" />
                <span>{ATIDETO_BRAND.phone}</span>
              </a>
              <a
                href={ATIDETO_BRAND.clientConnectUrl}
                target="_blank"
                rel="noopener noreferrer"
                className={styles.channelLink}
              >
                <span>Official Portal: atideto.in/client-connect</span>
                <ArrowUpRight size={16} style={{ color: "var(--accent-bright)" }} aria-hidden="true" />
              </a>
            </div>
          </div>

          <div className={styles.formBox}>
            <form onSubmit={handleSubmit} noValidate className={styles.formGrid}>
              <div className="sr-only" aria-hidden="true">
                <label htmlFor="website-field">Leave blank</label>
                <input
                  id="website-field"
                  type="text"
                  tabIndex={-1}
                  autoComplete="off"
                  value={form.honeypot}
                  onChange={(e) => setForm({ ...form, honeypot: e.target.value })}
                />
              </div>

              <div className={styles.formTwoCol}>
                <div className={styles.field}>
                  <label htmlFor="contact-name" className={styles.label}>
                    Name *
                  </label>
                  <input
                    id="contact-name"
                    name="name"
                    type="text"
                    required
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    className={styles.input}
                    aria-invalid={Boolean(errors.name)}
                    placeholder="Your full name"
                  />
                  {errors.name && <span className={styles.errorMsg}>{errors.name}</span>}
                </div>

                <div className={styles.field}>
                  <label htmlFor="contact-email" className={styles.label}>
                    Business Email *
                  </label>
                  <input
                    id="contact-email"
                    name="email"
                    type="email"
                    required
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                    className={styles.input}
                    aria-invalid={Boolean(errors.email)}
                    placeholder="you@company.com"
                  />
                  {errors.email && <span className={styles.errorMsg}>{errors.email}</span>}
                </div>
              </div>

              <div className={styles.formTwoCol}>
                <div className={styles.field}>
                  <label htmlFor="contact-service" className={styles.label}>
                    Editing Service (optional)
                  </label>
                  <select
                    id="contact-service"
                    name="service"
                    value={form.service}
                    onChange={(e) => setForm({ ...form, service: e.target.value })}
                    className={styles.select}
                  >
                    <option value="">Not sure yet / Multiple</option>
                    {SERVICE_OFFERINGS.map((s) => (
                      <option key={s.slug} value={s.slug}>
                        {s.title}
                      </option>
                    ))}
                  </select>
                </div>

                <div className={styles.field}>
                  <label htmlFor="contact-partnership" className={styles.label}>
                    Working Arrangement (optional)
                  </label>
                  <select
                    id="contact-partnership"
                    name="partnership"
                    value={form.partnership}
                    onChange={(e) => setForm({ ...form, partnership: e.target.value })}
                    className={styles.select}
                  >
                    <option value="">Not sure yet / Let&apos;s discuss</option>
                    {publishedModels.map((model) => (
                      <option key={model.id} value={model.id}>
                        {model.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className={styles.formTwoCol}>
                <div className={styles.field}>
                  <label htmlFor="contact-company" className={styles.label}>
                    Company / Channel
                  </label>
                  <input
                    id="contact-company"
                    name="company"
                    type="text"
                    value={form.company}
                    onChange={(e) => setForm({ ...form, company: e.target.value })}
                    className={styles.input}
                    placeholder="Brand, agency, or handle"
                  />
                </div>

                <div className={styles.field}>
                  <label htmlFor="contact-reference" className={styles.label}>
                    Reference / Footage URL
                  </label>
                  <input
                    id="contact-reference"
                    name="referenceUrl"
                    type="url"
                    value={form.referenceUrl}
                    onChange={(e) => setForm({ ...form, referenceUrl: e.target.value })}
                    className={styles.input}
                    aria-invalid={Boolean(errors.referenceUrl)}
                    placeholder="https://..."
                  />
                  {errors.referenceUrl && <span className={styles.errorMsg}>{errors.referenceUrl}</span>}
                </div>
              </div>

              <div className={styles.field}>
                <label htmlFor="contact-brief" className={styles.label}>
                  Project Brief *
                </label>
                <textarea
                  id="contact-brief"
                  name="brief"
                  required
                  value={form.brief}
                  onChange={(e) => setForm({ ...form, brief: e.target.value })}
                  className={styles.textarea}
                  aria-invalid={Boolean(errors.brief)}
                  placeholder="Share project scope, expected volume, and deadline..."
                />
                {errors.brief && <span className={styles.errorMsg}>{errors.brief}</span>}
              </div>

              {serverResponse && (
                <div
                  role="status"
                  className={`${styles.statusBanner} ${
                    serverResponse.type === "accepted"
                      ? styles.statusSuccess
                      : serverResponse.type === "error"
                        ? styles.errorMsg
                        : styles.statusInfo
                  }`}
                >
                  <p style={{ margin: 0 }}>{serverResponse.message}</p>
                  {serverResponse.mailtoHref && (
                    <a
                      href={serverResponse.mailtoHref}
                      className="btn-primary"
                      style={{ marginTop: "12px" }}
                    >
                      Open pre-filled email to {ATIDETO_BRAND.email}
                    </a>
                  )}
                </div>
              )}

              <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: "12px" }}>
                <button type="submit" disabled={submitting} className="btn-primary">
                  {submitting ? "Sending brief..." : "Send Project Brief"}
                </button>
                <span style={{ fontSize: "0.8125rem", color: "var(--text-muted)" }}>
                  Handled under our <Link href="/privacy" style={{ textDecoration: "underline" }}>Privacy Notice</Link>.
                </span>
              </div>
            </form>
          </div>
        </div>
      </div>
    </section>
  );
}
