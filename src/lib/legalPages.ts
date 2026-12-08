// Server-side loading for /terms/ and /privacy/: content (complete_data merged over the defaults in
// legalPageDefaults.ts) and route metadata. Server-only: do not import from a "use client" module
// (it pulls in mongoose and jsdom through the content and sanitiser imports).

import type { Metadata } from "next";
import { getCachedSiteContent } from "@/lib/content";
import { sanitizePostHtml } from "@/lib/blog-public";
import { cleanMojibake, makeLinksDoFollow } from "@/lib/utils";
import { normalizeHtmlLinks, withTrailingSlash } from "@/lib/url";
import { BASE_URL } from "@/lib/constants";
import { resolveRobotsMetadata } from "@/lib/seo";
import {
  LEGAL_PAGE_FALLBACK_TITLES,
  LEGAL_PAGE_KEYS,
  LEGAL_PAGE_PATHS,
  mergeLegalPage,
  type LegalPageData,
  type LegalPageKind,
} from "@/lib/legalPageDefaults";

/**
 * Section HTML is written in the admin rich-text editor and injected with dangerouslySetInnerHTML,
 * so it goes through the same pipeline as other CMS rich text: real DOMPurify (the blog sanitiser,
 * fails closed, keeps target and adds rel="noopener noreferrer" to target=_blank links), then the
 * RichTextRenderer link clean-ups (no "nofollow", trailing slash on internal links).
 */
function sanitizeLegalHtml(html: string): string {
  if (!html) return "";
  return normalizeHtmlLinks(makeLinksDoFollow(sanitizePostHtml(cleanMojibake(html))));
}

/** Page content for rendering: stored content over the defaults, section HTML sanitised. */
export async function getLegalPage(kind: LegalPageKind): Promise<LegalPageData> {
  const data = await getCachedSiteContent();
  const page = mergeLegalPage(kind, data?.[LEGAL_PAGE_KEYS[kind]]);
  return {
    ...page,
    sections: page.sections.map((s) => ({ ...s, content: sanitizeLegalHtml(s.content) })),
  };
}

const str = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : "");

function absoluteUrl(path: string): string | undefined {
  if (!path) return undefined;
  if (/^https?:\/\//i.test(path)) return path;
  return `${BASE_URL}${path.startsWith("/") ? "" : "/"}${path}`;
}

/** generateMetadata for the route layouts, from the page's SEO settings (Admin > Legal Pages > SEO). */
export async function getLegalPageMetadata(kind: LegalPageKind): Promise<Metadata> {
  const data = await getCachedSiteContent();
  const isGlobalNoIndex = !!data?.settings?.globalNoIndex;
  const stored = data?.[LEGAL_PAGE_KEYS[kind]];
  const seo: Record<string, any> = stored?.seo && typeof stored.seo === "object" ? stored.seo : {};

  const pageUrl = `${BASE_URL}${LEGAL_PAGE_PATHS[kind]}`;
  // SeoEditor auto-fills "<BASE_URL>/<slug>" without the trailing slash; every page URL on this site
  // ends in "/" (the slash-less one redirects), so a same-site canonical gets its slash back.
  const canonical = str(seo.canonicalUrl) ? withTrailingSlash(str(seo.canonicalUrl)) : pageUrl;

  const metaTitle = str(seo.metaTitle);
  const title = metaTitle || LEGAL_PAGE_FALLBACK_TITLES[kind];
  const description = str(seo.metaDescription) || undefined;
  const ogImage = absoluteUrl(str(seo.ogImage) || str(seo.featuredImage) || str(data?.settings?.favicon));
  const twitterImage = absoluteUrl(str(seo.twitterImage)) || ogImage;

  return {
    // A meta title typed in the SEO box is the full title (as on CMS pages); the fallback keeps the
    // site's "%s | Site name" template, as before.
    title: metaTitle ? { absolute: metaTitle } : title,
    description,
    alternates: {
      canonical,
    },
    robots: resolveRobotsMetadata(seo, isGlobalNoIndex),
    openGraph: {
      type: "website",
      url: canonical,
      siteName: str(data?.settings?.siteTitle) || "Mohsin Designs",
      title: str(seo.ogTitle) || title,
      description: str(seo.ogDescription) || description,
      ...(ogImage ? { images: [{ url: ogImage, alt: str(seo.featuredImageAlt) || title }] } : {}),
    },
    twitter: {
      card: seo.twitterCard === "summary" ? "summary" : "summary_large_image",
      title: str(seo.twitterTitle) || str(seo.ogTitle) || title,
      description: str(seo.twitterDescription) || str(seo.ogDescription) || description,
      ...(twitterImage ? { images: [twitterImage] } : {}),
      site: "@MohsinDesigns",
      creator: "@MohsinDesigns",
    },
  };
}
