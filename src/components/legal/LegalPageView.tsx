// Server component: the /terms/ and /privacy/ page body (same design the hand-written pages had).
// Section HTML arrives already sanitised (src/lib/legalPages.ts); its look comes from the
// `.legal-content` rules at the end of globals.css.

import PageBreadcrumbs from "@/components/PageBreadcrumbs";
import CustomSchemaMarkup from "@/components/CustomSchemaMarkup";
import FadeIn from "@/components/legal/FadeIn";
import { Icon } from "@/config/icons";
import {
  LEGAL_PAGE_BREADCRUMBS,
  LEGAL_PAGE_PATHS,
  formatLegalDate,
  isEmptyLegalSection,
  type LegalPageData,
  type LegalPageKind,
} from "@/lib/legalPageDefaults";

const CARD = "bg-card rounded-2xl border border-border p-6 md:p-8";
const HIGHLIGHT_CARD =
  "bg-gradient-to-r from-brand-blue/5 dark:from-brand-yellow/5 via-card to-brand-blue/5 dark:to-brand-yellow/5 rounded-2xl border border-brand-blue/20 dark:border-brand-yellow/20 p-6 md:p-8";

export default function LegalPageView({ kind, page }: { kind: LegalPageKind; page: LegalPageData }) {
  // Number only the sections that have a title, in their current order ("1. Introduction" ...).
  let titled = 0;
  const sections = page.sections
    .filter((s) => !isEmptyLegalSection(s))
    .map((s) => {
      const hasTitle = !!s.title.trim();
      if (hasTitle) titled += 1;
      return { ...s, heading: hasTitle && page.numberSections ? `${titled}. ${s.title.trim()}` : s.title.trim() };
    });
  const lastUpdated = formatLegalDate(page.lastUpdated);
  const breadcrumb = (typeof page.seo?.breadcrumbTitle === "string" && page.seo.breadcrumbTitle.trim()) || LEGAL_PAGE_BREADCRUMBS[kind];
  const email = page.contact.email;

  return (
    <div className="min-h-screen bg-background">
      <CustomSchemaMarkup schemaData={page.seo?.schemaData} />

      {/* Hero Section */}
      <section className="relative bg-background overflow-hidden pt-32 pb-16">
        <div className="absolute inset-0">
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,_rgb(var(--color-brand-accent-rgb)/0.08)_0%,_transparent_70%)]" />
          <div className="absolute top-0 left-0 right-0 h-px bg-gradient-to-r from-transparent via-brand-blue/20 dark:via-brand-yellow/20 to-transparent" />
        </div>

        <div className="max-w-4xl mx-auto px-6 md:px-8 relative z-10">
          <FadeIn className="text-center mb-8">
            <PageBreadcrumbs
              align="center"
              className="mb-6"
              items={[{ name: "Home", url: "/" }, { name: breadcrumb, url: LEGAL_PAGE_PATHS[kind] }]}
            />
            <div className="inline-flex items-center gap-2 bg-brand-blue/5 dark:bg-brand-yellow/5 px-4 py-2 rounded-full border border-brand-blue/10 dark:border-brand-yellow/10 mb-6">
              <Icon name={page.badgeIcon} className="w-4 h-4 text-brand-blue dark:text-brand-yellow" />
              <span className="text-brand-blue dark:text-brand-yellow uppercase tracking-wider text-xs font-semibold">{page.badge}</span>
            </div>
            {/* Accent word in a solid brand colour: the old gradient faded it into the background
                (towards white in light mode, clipping the last letter in dark mode). */}
            <h1 className="text-5xl md:text-6xl lg:text-7xl font-black text-foreground mb-4">
              {page.titleMain} <span className="text-brand-blue dark:text-brand-yellow">{page.titleAccent}</span>
            </h1>
            {lastUpdated ? <p className="text-muted-foreground text-lg">Last updated: {lastUpdated}</p> : null}
          </FadeIn>
        </div>
      </section>

      {/* Content Section */}
      <section className="relative pb-24">
        <div className="max-w-4xl mx-auto px-6 md:px-8">
          <FadeIn delay={0.2} className="space-y-6">
            {sections.map((section) => (
              <div key={section.id} className={section.highlight ? HIGHLIGHT_CARD : CARD}>
                {section.heading ? (
                  <h2 className="text-xl md:text-2xl font-bold text-foreground mb-4 flex items-center gap-2">
                    {section.icon ? <Icon name={section.icon} className="w-5 h-5 shrink-0 text-brand-blue dark:text-brand-yellow" /> : null}
                    {section.heading}
                  </h2>
                ) : null}
                {section.content ? (
                  <div
                    className={`legal-content${section.listStyle === "x" ? " legal-list-x" : ""}`}
                    dangerouslySetInnerHTML={{ __html: section.content }}
                  />
                ) : null}
              </div>
            ))}

            {/* Contact */}
            <div className="bg-gradient-to-r from-brand-blue/10 dark:from-brand-yellow/10 via-card to-brand-blue/10 dark:to-brand-yellow/10 rounded-2xl border border-brand-blue/30 dark:border-brand-yellow/30 p-6 md:p-8 text-center">
              <Icon name="Mail" className="w-10 h-10 text-brand-blue dark:text-brand-yellow mx-auto mb-4" />
              <h2 className="text-xl md:text-2xl font-bold text-foreground mb-4">{page.contact.title}</h2>
              <p className="text-muted-foreground mb-4">{page.contact.text}</p>
              <a
                href={`mailto:${email}`}
                className="inline-flex items-center gap-2 text-brand-blue dark:text-brand-yellow hover:underline font-semibold"
              >
                {email}
                <Icon name="ArrowRight" className="w-4 h-4" />
              </a>
            </div>

            {/* Footer */}
            <p className="text-center text-xs text-muted-foreground/85 pt-8">
              © {new Date().getFullYear()} Mohsin Designs. All rights reserved.
            </p>
          </FadeIn>
        </div>
      </section>
    </div>
  );
}
