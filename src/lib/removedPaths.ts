/**
 * The site only has the pages that are in the dashboard, and no built-in redirects.
 * These old addresses were removed (they now 404), but links saved in older content still use
 * them, so every internal link is pointed at the real page when it is shown
 * (withTrailingSlash in src/lib/url.ts calls mapOldPath, and so does currentHref).
 */
const OLD_PATHS: Record<string, string> = {
  "/locations": "/location/",
  "/gallery": "/portfolio/",
  "/contact": "/contact-mohsin-designs/",
  "/contact-us": "/contact-mohsin-designs/",
  "/about": "/about-us/",
  "/blog": "/blogs/",
  "/privacy-policy": "/privacy/",
  "/terms-of-service": "/terms/",
};

/** "/contact" -> "/contact-mohsin-designs/", "/blog/x" -> "/blogs/x/"; any other path unchanged. */
export function mapOldPath(path: string): string {
  const clean = path.replace(/\/+$/, "").toLowerCase();
  if (OLD_PATHS[clean]) return OLD_PATHS[clean];
  const blogPost = path.match(/^\/blog\/([^/]+)\/?$/i);
  if (blogPost) return `/blogs/${blogPost[1]}/`;
  return path;
}

export function currentHref<T>(href: T): T | string {
  if (typeof href !== "string") return href;
  const m = href.match(/^(\/[^?#]*)([?#].*)?$/);
  if (!m || href.startsWith("//")) return href;
  const mapped = mapOldPath(m[1]);
  return mapped === m[1] ? href : mapped + (m[2] || "");
}
