/**
 * The site only has the pages that are in the dashboard. /locations/ and /gallery/ were second
 * addresses for the Location and Portfolio pages; they were removed (they now 404, no redirect).
 * Links saved in older content still point at them, so they are sent to the real page when shown.
 */
const REMOVED: Record<string, string> = {
  "/locations": "/location/",
  "/gallery": "/portfolio/",
};

export function currentHref<T>(href: T): T | string {
  if (typeof href !== "string") return href;
  const m = href.match(/^(\/[a-z]+)\/?([?#].*)?$/i);
  if (!m) return href;
  const to = REMOVED[m[1].toLowerCase()];
  return to ? to + (m[2] || "") : href;
}
