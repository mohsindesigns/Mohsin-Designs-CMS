import { describe, it, expect } from "vitest";
import {
  NOINDEX_ROBOTS_TXT,
  addDisallowRule,
  buildDefaultRobotsTxt,
  buildLlmsTxt,
  checkRobotsTxt,
  compileExcludes,
  defaultLlmsConfig,
  emptyLlmsLinks,
  normalizeLlmsConfig,
  normalizeRobotsConfig,
  resolveRobotsTxt,
  type LlmsConfig,
} from "../lib/seoFiles";

const BASE = "https://example.com";

describe("robots.txt", () => {
  it("default rules match the previous robots.ts output and pass the checker", () => {
    const text = buildDefaultRobotsTxt(BASE);
    expect(text.startsWith("User-agent: *\nAllow: /\nAllow: /_next/image\nDisallow: /api/\n")).toBe(true);
    expect(text).toContain("User-agent: GPTBot\nAllow: /\nDisallow: /cdn-cgi/\n");
    expect(text.trimEnd().endsWith(`Sitemap: ${BASE}/sitemap.xml`)).toBe(true);
    expect(checkRobotsTxt(text, BASE)).toEqual([]);
  });

  it("serves custom text, falls back to the defaults when it is blank, and global noindex wins", () => {
    const custom = { mode: "custom" as const, customText: "User-agent: *\r\nDisallow: /x/" };
    expect(resolveRobotsTxt(custom, { baseUrl: BASE, globalNoIndex: false })).toBe("User-agent: *\nDisallow: /x/\n");
    expect(resolveRobotsTxt({ mode: "custom", customText: "  " }, { baseUrl: BASE, globalNoIndex: false })).toBe(buildDefaultRobotsTxt(BASE));
    expect(resolveRobotsTxt(custom, { baseUrl: BASE, globalNoIndex: true })).toBe(NOINDEX_ROBOTS_TXT);
  });

  it("flags rules that hide the whole site from search", () => {
    const issues = checkRobotsTxt(`User-agent: *\nDisallow: /\n\nSitemap: ${BASE}/sitemap.xml`, BASE);
    expect(issues).toHaveLength(1);
    expect(issues[0]).toMatchObject({ line: 1, level: "error" });
    expect(issues[0].message).toContain("all search engines");
  });

  it("does not flag blocking a single AI crawler, or Disallow: / overridden by Allow: /", () => {
    const text = `User-agent: GPTBot\nDisallow: /\n\nUser-agent: *\nDisallow: /\nAllow: /\n\nSitemap: ${BASE}/sitemap.xml`;
    expect(checkRobotsTxt(text, BASE)).toEqual([]);
  });

  it("reports malformed lines, orphan rules, unknown fields, bad sitemaps and a missing sitemap", () => {
    const text = "Disallow: /early/\nUser-agent: *\nDisalow: /typo/\nthis is wrong\nDisallow: private\nSitemap: /sitemap.xml";
    const issues = checkRobotsTxt(text, BASE);
    const byLine = Object.fromEntries(issues.map((i) => [i.line, i.level]));
    expect(byLine).toMatchObject({ 1: "error", 3: "warning", 4: "error", 5: "warning", 6: "error" });

    const noSitemap = checkRobotsTxt("User-agent: *\nDisallow: /admin/", BASE);
    expect(noSitemap).toEqual([expect.objectContaining({ line: 0, level: "warning" })]);
    expect(checkRobotsTxt("# just a comment", BASE).some((i) => i.message.includes("no \"User-agent\""))).toBe(true);
  });

  it("adds Disallow rules to the User-agent: * group", () => {
    const text = buildDefaultRobotsTxt(BASE);
    const next = addDisallowRule(text, "thank-you/");
    expect(next).toContain("Disallow: /tag/\nDisallow: /thank-you/\n\nUser-agent: AhrefsBot");
    expect(addDisallowRule(next, "/thank-you/")).toBe(next);
    expect(addDisallowRule(text, "https://example.com/secret/?a=1")).toContain("Disallow: /secret/?a=1");
    expect(addDisallowRule("User-agent: GPTBot\nDisallow: /", "/x/")).toBe("User-agent: *\nDisallow: /x/\n\nUser-agent: GPTBot\nDisallow: /\n");
    expect(addDisallowRule(text, "   ")).toBe(text);
  });

  it("normalizes stored settings", () => {
    expect(normalizeRobotsConfig(null)).toEqual({ mode: "auto", customText: "", updatedAt: undefined, updatedBy: undefined });
    expect(normalizeRobotsConfig({ mode: "weird", customText: 5 }).mode).toBe("auto");
  });
});

describe("llms.txt", () => {
  const config = (patch: Partial<LlmsConfig> = {}): LlmsConfig => ({
    ...defaultLlmsConfig(),
    intro: "Intro text.",
    footer: "## Contact\n\nCall us.",
    ...patch,
  });

  const links = () => {
    const l = emptyLlmsLinks();
    l.pages = [
      { title: "Home", url: `${BASE}/`, description: "The home page." },
      { title: "About", url: `${BASE}/about-us/` },
    ];
    l.services = [
      { title: "SEO [Pro]", url: `${BASE}/services/seo/`, description: "<p>Rank &amp; grow\n fast.</p>" },
      { title: "About again", url: `${BASE}/About-Us/` },
    ];
    l.blog = [
      { title: "Post A", url: `${BASE}/blogs/a/` },
      { title: "Old 1", url: `${BASE}/blogs/old-1/` },
      { title: "Old 2", url: `${BASE}/blogs/old-2/` },
    ];
    return l;
  };

  it("renders title, summary, intro, sections and footer in llmstxt.org format", () => {
    const { text, counts, total } = buildLlmsTxt(config({ summary: "We build\nsites." }), links());
    expect(text).toBe(
      [
        "# Mohsin Designs",
        "",
        "> We build sites.",
        "",
        "Intro text.",
        "",
        "## Main Pages",
        "",
        `- [Home](${BASE}/): The home page.`,
        `- [About](${BASE}/about-us/)`,
        "",
        "## Services",
        "",
        `- [SEO \\[Pro\\]](${BASE}/services/seo/): Rank & grow fast.`,
        "",
        "## Blog Posts",
        "",
        `- [Post A](${BASE}/blogs/a/)`,
        `- [Old 1](${BASE}/blogs/old-1/)`,
        `- [Old 2](${BASE}/blogs/old-2/)`,
        "",
        "## Contact",
        "",
        "Call us.",
        "",
      ].join("\n")
    );
    // The duplicate /About-Us/ is listed once, in the first section that has it.
    expect(counts).toMatchObject({ pages: 2, services: 1, blog: 3, locations: 0 });
    expect(total).toBe(6);
  });

  it("honours switched-off sections, renamed headings, order and exclusions", () => {
    const c = config({
      sections: [
        { key: "blog", heading: "Articles", enabled: true },
        { key: "pages", heading: "Main Pages", enabled: false },
      ] as LlmsConfig["sections"],
      excludeUrls: ["/blogs/old-*", `${BASE}/blogs/a`],
    });
    const { text, counts } = buildLlmsTxt(normalizeLlmsConfig(c), links());
    expect(text).not.toContain("## Main Pages");
    expect(text.indexOf("## Services")).toBeGreaterThan(-1);
    expect(text).not.toContain("## Articles"); // every blog link was excluded, so the empty section is dropped
    expect(text).toContain(`- [About again](${BASE}/About-Us/)`); // pages is off, so the services copy is listed
    expect(counts).toMatchObject({ blog: 0, pages: 0, services: 2 });
  });

  it("serves hand-written text as is in custom mode", () => {
    const { text, total } = buildLlmsTxt(config({ mode: "custom", customText: "# Mine\r\n\r\n> Hi" }), links());
    expect(text).toBe("# Mine\n\n> Hi\n");
    expect(total).toBe(0);
  });

  it("matches exclusions by path, full URL, case and wildcard", () => {
    const isExcluded = compileExcludes(["/Careers", "https://example.com/usa/texas/*", "  "]);
    expect(isExcluded("/careers/")).toBe(true);
    expect(isExcluded("/usa/texas/")).toBe(true);
    expect(isExcluded("/usa/texas/dallas/")).toBe(true);
    expect(isExcluded("/usa/")).toBe(false);
    expect(isExcluded("/careers-old/")).toBe(false);
  });

  it("normalizes stored settings: unknown sections dropped, new ones appended, text clamped", () => {
    const n = normalizeLlmsConfig({
      title: "  Acme \n Inc ",
      sections: [{ key: "blog", heading: "", enabled: false }, { key: "nope", heading: "x" }, { key: "blog", heading: "dup" }],
      excludeUrls: "/a/\n\n /b/ \n",
      includeNoindex: "yes",
    });
    expect(n.title).toBe("Acme Inc");
    expect(n.sections[0]).toEqual({ key: "blog", heading: "Blog Posts", enabled: false });
    expect(n.sections.map((s) => s.key)).toEqual(["blog", "pages", "services", "industries", "locations", "portfolio", "legal"]);
    expect(n.excludeUrls).toEqual(["/a/", "/b/"]);
    expect(n.includeNoindex).toBe(false);
    expect(n.intro).toBe(defaultLlmsConfig().intro);
  });
});
