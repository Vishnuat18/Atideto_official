import type { Metadata, Viewport } from "next";
import { Barlow_Condensed, IBM_Plex_Mono, Plus_Jakarta_Sans } from "next/font/google";
import { ATIDETO_BRAND } from "@/data/brand";
import { getSiteUrl } from "@/lib/siteUrl";
import { buildOrganizationJsonLd, buildWebSiteJsonLd, serializeJsonLd } from "@/lib/seo";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { ScrollPlayheadRail } from "@/components/ScrollPlayheadRail";
import "@/styles/globals.css";

const barlowCondensed = Barlow_Condensed({
  subsets: ["latin"],
  weight: ["600", "700"],
  variable: "--font-barlow-condensed",
  display: "swap",
});

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-jakarta-sans",
  display: "swap",
});

const ibmPlexMono = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["400", "500"],
  variable: "--font-ibm-plex-mono",
  display: "swap",
});

const siteUrl = getSiteUrl();

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#07080b",
};

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: `${ATIDETO_BRAND.name} — Video Editing & Post-Production`,
    template: `%s | ${ATIDETO_BRAND.name}`,
  },
  description:
    "Commercial video editing, short-form retention cuts, color grading, and motion post-production by Atideto Technologies in Tamil Nadu, India.",
  openGraph: {
    type: "website",
    siteName: ATIDETO_BRAND.name,
    title: `${ATIDETO_BRAND.name} — Cut for Motion`,
    description:
      "Commercial video editing, short-form retention cuts, color grading, and motion post-production studio portfolio.",
    images: [
      {
        url: "/media/og-share.jpg",
        width: 1200,
        height: 630,
        alt: "Atideto Technologies — Video editing & post-production",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: `${ATIDETO_BRAND.name} — Cut for Motion`,
    description: "Video editing & post-production studio portfolio.",
    images: ["/media/og-share.jpg"],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${barlowCondensed.variable} ${plusJakartaSans.variable} ${ibmPlexMono.variable}`}
    >
      <body>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: serializeJsonLd(buildOrganizationJsonLd()),
          }}
        />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: serializeJsonLd(buildWebSiteJsonLd()),
          }}
        />
        <a href="#main-content" className="skip-link">
          Skip to main content
        </a>
        <SiteHeader />
        <ScrollPlayheadRail />
        <main id="main-content">{children}</main>
        <SiteFooter />
      </body>
    </html>
  );
}
