import { describe, it, expect } from "vitest";
import { withTrailingSlash, normalizeHtmlLinks } from "../lib/url";
import { currentHref } from "../lib/removedPaths";

describe("old paths", () => {
  it("maps", () => {
    expect(withTrailingSlash("/contact")).toBe("/contact-mohsin-designs/");
    expect(withTrailingSlash("/contact/#form")).toBe("/contact-mohsin-designs/#form");
    expect(withTrailingSlash("/about")).toBe("/about-us/");
    expect(withTrailingSlash("/blog/my-post")).toBe("/blogs/my-post/");
    expect(withTrailingSlash("/locations")).toBe("/location/");
    expect(withTrailingSlash("https://mohsindesigns.com/gallery")).toBe("https://mohsindesigns.com/portfolio/");
    expect(withTrailingSlash("/contact-mohsin-designs")).toBe("/contact-mohsin-designs/");
    expect(withTrailingSlash("/usa/texas")).toBe("/usa/texas/");
    expect(withTrailingSlash("/blogs/x")).toBe("/blogs/x/");
    expect(currentHref("/locations?x=1")).toBe("/location/?x=1");
    expect(normalizeHtmlLinks('<a href="/contact">x</a>')).toBe('<a href="/contact-mohsin-designs/">x</a>');
  });
});
