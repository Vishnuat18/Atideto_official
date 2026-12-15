import type { MetadataRoute } from "next";
import { getSiteUrl } from "@/lib/siteUrl";

/**
 * Search-engine & AI-retrieval crawler policy.
 * - Explicitly allows Google, Bing, OpenAI search/user fetchers, and Perplexity search.
 * - Disallows `/api/` from crawling across all user agents.
 * - Preserves existing default policy for AI training tokens (e.g. GPTBot, Google-Extended);
 *   do not restrict or grant training access differently without owner approval.
 */
export default function robots(): MetadataRoute.Robots {
  const baseUrl = getSiteUrl();
  return {
    rules: [
      {
        userAgent: [
          "Googlebot",
          "Googlebot-Image",
          "Googlebot-Video",
          "Bingbot",
          "OAI-SearchBot",
          "ChatGPT-User",
          "PerplexityBot",
        ],
        allow: "/",
        disallow: ["/api/"],
      },
      {
        userAgent: "*",
        allow: "/",
        disallow: ["/api/"],
      },
    ],
    sitemap: `${baseUrl}/sitemap.xml`,
    host: baseUrl,
  };
}
