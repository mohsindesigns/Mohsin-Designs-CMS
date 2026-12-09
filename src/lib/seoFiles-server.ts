// Server side of robots.txt / llms.txt: the stored settings (site_contents "robots_txt" and
// "llms_txt") and the page lists llms.txt is built from. Server-only (mongoose): never import from a
// "use client" module; the pure half is seoFiles.ts.
//
// "Is this URL public?" follows src/app/sitemap.ts: published and not trashed, noindex left out
// (unless the llms.txt settings ask for it), the homepage listed once at "/", location pages at
// their canonical /country/state/city/ path and skipped when that chain can't be resolved.

import connectToDatabase from "@/lib/mongodb";
import SiteContent from "@/models/Content";
import Page from "@/models/Page";
import Post from "@/models/Post";
import Portfolio from "@/models/Portfolio";
import { BASE_URL } from "@/lib/constants";
import { resolveLocationPaths } from "@/lib/locationPath";
import { LEGAL_PAGE_FALLBACK_TITLES, LEGAL_PAGE_KEYS, LEGAL_PAGE_PATHS, type LegalPageKind } from "@/lib/legalPageDefaults";
import {
  LLMS_CONTENT_KEY,
  ROBOTS_CONTENT_KEY,
  buildLlmsTxt,
  emptyLlmsLinks,
  normalizeLlmsConfig,
  normalizeRobotsConfig,
  plainText,
  resolveRobotsTxt,
  type LlmsBuildResult,
  type LlmsConfig,
  type LlmsLink,
  type LlmsLinks,
  type RobotsConfig,
} from "@/lib/seoFiles";

// Same rule as PUBLIC_POST_QUERY / PUBLIC_PORTFOLIO_QUERY (blog-public.ts, portfolio-public.ts),
// repeated here so the robots.txt/llms.txt routes don't load the HTML sanitiser those modules pull in.
const PUBLIC = { status: "published", isTrashed: { $ne: true } } as const;

const LOCATION_TEMPLATES = new Set(["country", "state", "city"]);

// Order of hub pages in "Main Pages" (lower first); anything not listed comes after, by title.
const HUB_ORDER: Record<string, number> = {
  about: 1, "new-about": 1, newabout: 1, services: 2, "service-area": 3, industries: 4, gallery: 5, portfolio: 5,
  locations: 6, location: 6, team: 7, careers: 8, reviews: 9, faq: 10, blog: 11, contact: 12,
};

async function db(): Promise<boolean> {
  return !!(await connectToDatabase());
}

async function readStored(key: string): Promise<unknown> {
  if (!(await db())) throw new Error("Database unavailable");
  const doc: any = await SiteContent.findOne({ key }).lean();
  return doc?.data;
}

async function writeStored(key: string, data: unknown) {
  if (!(await db())) throw new Error("Database unavailable");
  await SiteContent.updateOne({ key }, { $set: { data, lastUpdated: new Date() } }, { upsert: true });
}

/** Saved robots.txt settings (defaults when never saved). Throws when the database is down. */
export async function getRobotsConfig(): Promise<RobotsConfig> {
  return normalizeRobotsConfig(await readStored(ROBOTS_CONTENT_KEY));
}

/** Saved llms.txt settings (defaults when never saved). Throws when the database is down. */
export async function getLlmsConfig(): Promise<LlmsConfig> {
  return normalizeLlmsConfig(await readStored(LLMS_CONTENT_KEY));
}

export async function saveRobotsConfig(config: RobotsConfig) {
  await writeStored(ROBOTS_CONTENT_KEY, config);
}

export async function saveLlmsConfig(config: LlmsConfig) {
  await writeStored(LLMS_CONTENT_KEY, config);
}

/** Settings > "Discourage search engines". */
export async function getGlobalNoIndexSetting(): Promise<boolean> {
  if (!(await db())) return false;
  const doc: any = await SiteContent.findOne({ key: "complete_data" }, { "data.settings.globalNoIndex": 1 }).lean();
  return !!doc?.data?.settings?.globalNoIndex;
}

/** The robots.txt body to serve. Falls back to the default rules if the database can't be read. */
export async function getRobotsTxt(): Promise<string> {
  try {
    const [config, globalNoIndex] = await Promise.all([getRobotsConfig(), getGlobalNoIndexSetting()]);
    return resolveRobotsTxt(config, { baseUrl: BASE_URL, globalNoIndex });
  } catch (err) {
    console.error("robots.txt: could not read settings, serving the default rules", err);
    return resolveRobotsTxt(normalizeRobotsConfig(null), { baseUrl: BASE_URL, globalNoIndex: false });
  }
}

/** Builds llms.txt for the given settings (the saved ones when omitted). Throws when the database is down. */
export async function buildLlmsFile(config?: LlmsConfig): Promise<LlmsBuildResult> {
  const settings = config ?? (await getLlmsConfig());
  const links = settings.mode === "custom" && settings.customText.trim() ? emptyLlmsLinks() : await collectLlmsLinks(settings);
  return buildLlmsTxt(settings, links);
}

const abs = (path: string) => `${BASE_URL}${path}`;
const cleanSlug = (v: unknown) => String(v || "").replace(/^\/+|\/+$/g, "");
const firstText = (...values: unknown[]) => {
  for (const v of values) {
    const t = typeof v === "string" ? plainText(v) : "";
    if (t) return t;
  }
  return "";
};

/** Every public URL of the site, grouped by llms.txt section. */
export async function collectLlmsLinks(config: Pick<LlmsConfig, "includeNoindex">): Promise<LlmsLinks> {
  if (!(await db())) throw new Error("Database unavailable");
  const indexable = (seo: any) => config.includeNoindex || seo?.metaRobotsIndex !== "noindex";

  const [contentDoc, pages, posts, cases] = await Promise.all([
    SiteContent.findOne(
      { key: "complete_data" },
      {
        "data.settings.homepageId": 1,
        "data.services.services": 1,
        "data.home.seo": 1,
        "data.termsPage.titleMain": 1,
        "data.termsPage.titleAccent": 1,
        "data.termsPage.seo": 1,
        "data.privacyPage.titleMain": 1,
        "data.privacyPage.titleAccent": 1,
        "data.privacyPage.seo": 1,
      }
    ).lean() as Promise<any>,
    Page.find(PUBLIC)
      .select(
        "slug title template seo.metaDescription seo.ogDescription seo.metaRobotsIndex seo.canonicalUrl " +
          "content.countrySlug content.stateSlug content.citySlug content.parentLocationId content.parentLocationSlug content.serviceArea"
      )
      .lean() as Promise<any[]>,
    Post.find(PUBLIC)
      .select("title slug excerpt seo.metaDescription seo.metaRobotsIndex publishedAt createdAt")
      .sort({ publishedAt: -1, createdAt: -1 })
      .lean() as Promise<any[]>,
    Portfolio.find(PUBLIC)
      .select("title slug summary seo.metaDescription seo.metaRobotsIndex publishedAt createdAt")
      .sort({ publishedAt: -1, createdAt: -1 })
      .lean() as Promise<any[]>,
  ]);

  const data = contentDoc?.data || {};
  const homepageId = data.settings?.homepageId ? String(data.settings.homepageId) : "";
  const links = emptyLlmsLinks();

  // ── Main pages: home first, then hub pages, then the fixed blog / portfolio indexes ──
  const homeDoc = pages.find((p) => homepageId && String(p._id) === homepageId)
    || pages.find((p) => p.template === "home" && ["home", "homepage"].includes(cleanSlug(p.slug)));
  links.pages.push({
    title: "Home",
    url: abs("/"),
    description: firstText(homeDoc?.seo?.metaDescription, homeDoc?.seo?.ogDescription, data.home?.seo?.metaDescription),
  });

  const fixedPaths = new Set(["", "home", "homepage", "blogs", "portfolio", "privacy", "terms"]);
  const hubPages: (LlmsLink & { order: number })[] = [];
  const serviceDetailPages: LlmsLink[] = [];
  const locationDocs: any[] = [];

  for (const p of pages) {
    if (homepageId && String(p._id) === homepageId) continue;
    if (LOCATION_TEMPLATES.has(p.template)) {
      locationDocs.push(p);
      continue;
    }
    if (!indexable(p.seo)) continue;
    let slug = cleanSlug(p.slug);
    if (fixedPaths.has(slug.toLowerCase())) continue;
    // /location/ and /locations/ render the same hub; /locations/ is its canonical address.
    if (slug === "location") slug = "locations";
    const link = { title: plainText(p.title) || slug, url: abs(`/${slug}/`), description: firstText(p.seo?.metaDescription, p.seo?.ogDescription) };
    if (p.template === "industry") links.industries.push(link);
    else if (p.template === "service-detail") serviceDetailPages.push(link);
    else hubPages.push({ ...link, order: HUB_ORDER[p.template] ?? 50 });
  }

  hubPages.sort((a, b) => a.order - b.order || a.title.localeCompare(b.title));
  links.pages.push(...hubPages.map(({ order, ...link }) => link));
  const blogHub = pages.find((p) => cleanSlug(p.slug) === "blogs" || p.template === "blog");
  links.pages.push({ title: "Blog", url: abs("/blogs/"), description: firstText(blogHub?.seo?.metaDescription) || "All blog articles and guides." });
  links.pages.push({ title: "Portfolio", url: abs("/portfolio/"), description: "Case studies and selected client work." });
  links.industries.sort((a, b) => a.title.localeCompare(b.title));

  // ── Services: the Admin > Services catalog (its own order), then Service Detail pages ──
  const sData = data.services;
  const catalog: any[] = Array.isArray(sData) ? sData : Array.isArray(sData?.services) ? sData.services : [];
  for (const s of catalog) {
    if (!s || s.status === "draft" || s.isTrashed || !indexable(s.seo)) continue;
    if (homepageId && (String(s._id) === homepageId || s.slug === homepageId)) continue;
    const slug = cleanSlug(s.slug).replace(/^services\//, "");
    if (!slug) continue;
    links.services.push({
      title: plainText(s.title) || slug,
      url: abs(`/services/${slug}/`),
      description: firstText(s.seo?.metaDescription, s.description, s.tagline),
    });
  }
  serviceDetailPages.sort((a, b) => a.title.localeCompare(b.title));
  links.services.push(...serviceDetailPages);

  // ── Locations at their canonical path, country > state > city ──
  const locationIndex = resolveLocationPaths(locationDocs);
  const locations: LlmsLink[] = [];
  for (const p of locationDocs) {
    if (!indexable(p.seo)) continue;
    const path = locationIndex.byId.get(String(p._id))?.path;
    if (!path) continue;
    locations.push({ title: plainText(p.title) || path, url: abs(`/${path}/`), description: firstText(p.seo?.metaDescription, p.seo?.ogDescription) });
  }
  links.locations = locations.sort((a, b) => a.url.localeCompare(b.url));

  // ── Case studies and blog posts, newest first ──
  for (const c of cases) {
    const slug = cleanSlug(c.slug);
    if (!slug || !indexable(c.seo)) continue;
    links.portfolio.push({ title: plainText(c.title) || slug, url: abs(`/portfolio/${slug}/`), description: firstText(c.seo?.metaDescription, c.summary) });
  }
  for (const post of posts) {
    const slug = cleanSlug(post.slug);
    if (!slug || !indexable(post.seo)) continue;
    links.blog.push({ title: plainText(post.title) || slug, url: abs(`/blogs/${slug}/`), description: firstText(post.seo?.metaDescription, post.excerpt) });
  }

  // ── Legal pages ──
  for (const kind of ["privacy", "terms"] as LegalPageKind[]) {
    const stored = data[LEGAL_PAGE_KEYS[kind]] || {};
    if (!indexable(stored.seo)) continue;
    const title = plainText(`${stored.titleMain || ""} ${stored.titleAccent || ""}`) || LEGAL_PAGE_FALLBACK_TITLES[kind];
    links.legal.push({ title, url: abs(LEGAL_PAGE_PATHS[kind]), description: firstText(stored.seo?.metaDescription) });
  }

  return links;
}
