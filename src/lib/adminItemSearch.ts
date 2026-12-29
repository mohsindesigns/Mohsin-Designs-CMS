// Client-side admin search: matches a typed query against every text field of an item
// (reviews, services, projects, FAQs), not just its name/title.

// Keys whose values are images, links or ids - matching those gives false hits ("png", "https").
const SKIP_KEY = /^(_id|id|__v|avatar|image|images|img|photo|picture|icon|logo|src|url|href|link|video|thumbnail|.*(Image|Img|Url|Src|Icon|Logo|Photo|Avatar))$/;

function stripHtml(s: string): string {
  return s
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&quot;/g, '"');
}

function collectText(value: unknown, out: string[], depth: number): void {
  if (value == null || depth > 4) return;
  if (typeof value === "string") {
    out.push(stripHtml(value));
  } else if (typeof value === "number" || typeof value === "boolean") {
    out.push(String(value));
  } else if (Array.isArray(value)) {
    for (const v of value) collectText(v, out, depth + 1);
  } else if (typeof value === "object") {
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (SKIP_KEY.test(k)) continue;
      collectText(v, out, depth + 1);
    }
  }
}

/** All searchable text of an item, lower-cased with whitespace collapsed. */
export function itemSearchText(item: unknown): string {
  const parts: string[] = [];
  collectText(item, parts, 0);
  const rating = (item as any)?.rating;
  if (rating != null && rating !== "") parts.push(`${rating} star ${rating} stars`);
  return parts.join(" ").replace(/\s+/g, " ").toLowerCase();
}

/** True when every word of the query appears somewhere in the item's text. Empty query matches all. */
export function itemMatchesSearch(item: unknown, query: string): boolean {
  const terms = String(query || "").trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (terms.length === 0) return true;
  const hay = itemSearchText(item);
  return terms.every((t) => hay.includes(t));
}
