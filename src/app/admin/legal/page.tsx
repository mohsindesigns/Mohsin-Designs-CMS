"use client";

import { Suspense, useEffect, useState, type ReactNode } from "react";
import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";
import { ArrowDown, ArrowUp, ChevronDown, ChevronRight, ExternalLink, Loader2, Plus, Save, Trash2 } from "lucide-react";
import { adminApiUrl } from "@/lib/adminApi";
import { BASE_URL } from "@/lib/constants";
import IconSelector from "@/components/admin/IconSelector";
import SeoEditor from "@/components/admin/SeoEditor";
import {
  LEGAL_PAGE_KEYS,
  LEGAL_PAGE_LABELS,
  LEGAL_PAGE_PATHS,
  formatLegalDate,
  getLegalPageDefaults,
  isEmptyLegalSection,
  mergeLegalPage,
  newLegalSectionId,
  type LegalContact,
  type LegalPageData,
  type LegalPageKind,
  type LegalSection,
} from "@/lib/legalPageDefaults";

const RichTextEditor = dynamic(() => import("@/components/admin/RichTextEditor"), {
  ssr: false,
  loading: () => <div className="h-64 bg-[#f6f7f7] animate-pulse border border-[#c3c4c7] rounded-sm flex items-center justify-center text-[#8c8f94] text-xs">Loading Rich Text Editor...</div>
});

// Admin > Legal Pages: Terms of Service (/terms/) and Privacy Policy (/privacy/), stored in complete_data as
// `termsPage` / `privacyPage`. Defaults (the original wording) live in src/lib/legalPageDefaults.ts.

const KINDS: LegalPageKind[] = ["terms", "privacy"];
type PerKind<T> = Record<LegalPageKind, T>;

const INPUT = "w-full border border-[#8c8f94] bg-white px-3 py-1.5 text-[14px] rounded-[3px] focus:border-[#2271b1] outline-none";
const LABEL = "text-[13px] font-bold text-[#1d2327] block mb-1";
const HELP = "text-[12px] text-[#646970] mt-1 mb-0";
const SECONDARY_BTN = "bg-white border border-[#2271b1] text-[#2271b1] hover:bg-[#f6f7f7] hover:text-[#135e96] hover:border-[#135e96] px-2 py-1 text-[13px] rounded-[3px] transition-colors";
const ICON_BTN = "p-1 rounded-[3px] text-[#50575e] hover:bg-[#dcdcde] hover:text-[#1d2327] disabled:opacity-30 disabled:hover:bg-transparent";
const TAG = "shrink-0 text-[10px] font-bold uppercase tracking-wider border rounded-sm px-1 py-px";
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Pre-fill the canonical with this page's own URL (trailing slash). SeoEditor would otherwise auto-fill a
 *  slash-less URL as soon as it opens, which also flagged the page as changed. */
function withCanonical(kind: LegalPageKind, page: LegalPageData): LegalPageData {
  if (typeof page.seo?.canonicalUrl === "string" && page.seo.canonicalUrl.trim()) return page;
  return { ...page, seo: { ...page.seo, canonicalUrl: `${BASE_URL}${LEGAL_PAGE_PATHS[kind]}` } };
}

function todayIso() {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function Box({ title, actions, children }: { title: string; actions?: ReactNode; children: ReactNode }) {
  return (
    <div className="bg-white border border-[#c3c4c7] shadow-sm rounded-sm">
      <div className="flex items-center justify-between gap-2 px-3 py-2 border-b border-[#c3c4c7] bg-[#f6f7f7]">
        <h2 className="text-[14px] font-semibold text-[#1d2327] m-0">{title}</h2>
        {actions ? <div className="flex items-center gap-2 text-[12px]">{actions}</div> : null}
      </div>
      <div className="p-4 sm:p-5 space-y-4">{children}</div>
    </div>
  );
}

// useSearchParams() needs a Suspense boundary, or the production build can't prerender this page.
export default function LegalPagesAdmin() {
  return (
    <Suspense fallback={<div className="flex h-screen items-center justify-center text-[#646970] font-serif">Loading...</div>}>
      <LegalPagesEditor />
    </Suspense>
  );
}

function LegalPagesEditor() {
  // ?tab=terms / ?tab=privacy (the links in Pages > All Pages) opens that tab.
  const searchParams = useSearchParams();
  const requestedTab = KINDS.find((k) => k === searchParams.get("tab")) ?? null;
  const [pages, setPages] = useState<PerKind<LegalPageData> | null>(null);
  // Editor state as last loaded/saved (unsaved-changes marker) and the stored block as last read (conflict check).
  const [savedJson, setSavedJson] = useState<PerKind<string>>({ terms: "", privacy: "" });
  const [storedJson, setStoredJson] = useState<PerKind<string>>({ terms: "", privacy: "" });
  const [active, setActive] = useState<LegalPageKind>(requestedTab ?? "terms");
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<{ type: "ok" | "err"; msg: string } | null>(null);
  // If the content could not be read, never show an editor: saving it would overwrite the stored pages with defaults.
  const [loadError, setLoadError] = useState(false);

  const showToast = (type: "ok" | "err", msg: string) => {
    setToast({ type, msg });
    setTimeout(() => setToast(null), type === "err" ? 6000 : 3000);
  };

  // Follow a ?tab= change while this screen is already open (the tab buttons themselves don't touch the URL).
  useEffect(() => {
    if (requestedTab) setActive(requestedTab);
  }, [requestedTab]);

  useEffect(() => {
    fetch(adminApiUrl("/api/content"), { cache: "no-store" })
      .then((res) => {
        if (!res.ok) throw new Error(String(res.status));
        return res.json();
      })
      .then((json) => {
        const loaded = {} as PerKind<LegalPageData>;
        const stored = {} as PerKind<string>;
        for (const kind of KINDS) {
          const raw = json?.[LEGAL_PAGE_KEYS[kind]];
          loaded[kind] = withCanonical(kind, mergeLegalPage(kind, raw));
          stored[kind] = JSON.stringify(raw ?? null);
        }
        setPages(loaded);
        setSavedJson({ terms: JSON.stringify(loaded.terms), privacy: JSON.stringify(loaded.privacy) });
        setStoredJson(stored);
      })
      .catch(() => setLoadError(true));
  }, []);

  const isDirty = (kind: LegalPageKind) => !!pages && JSON.stringify(pages[kind]) !== savedJson[kind];
  const anyDirty = !!pages && KINDS.some(isDirty);

  // Warn before leaving the dashboard with unsaved edits.
  useEffect(() => {
    if (!anyDirty) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [anyDirty]);

  const updatePage = (kind: LegalPageKind, patch: Partial<LegalPageData>) =>
    setPages((prev) => (prev ? { ...prev, [kind]: { ...prev[kind], ...patch } } : prev));

  const updateContact = (kind: LegalPageKind, field: keyof LegalContact, value: string) =>
    setPages((prev) => (prev ? { ...prev, [kind]: { ...prev[kind], contact: { ...prev[kind].contact, [field]: value } } } : prev));

  const updateSections = (kind: LegalPageKind, fn: (sections: LegalSection[]) => LegalSection[]) =>
    setPages((prev) => (prev ? { ...prev, [kind]: { ...prev[kind], sections: fn(prev[kind].sections) } } : prev));

  const updateSection = (kind: LegalPageKind, id: string, patch: Partial<LegalSection>) =>
    updateSections(kind, (list) => list.map((s) => (s.id === id ? { ...s, ...patch } : s)));

  const moveSection = (kind: LegalPageKind, index: number, dir: -1 | 1) =>
    updateSections(kind, (list) => {
      const to = index + dir;
      if (to < 0 || to >= list.length) return list;
      const next = [...list];
      [next[index], next[to]] = [next[to], next[index]];
      return next;
    });

  const deleteSection = (kind: LegalPageKind, section: LegalSection) => {
    if (!confirm(`Delete the section "${section.title.trim() || "(no title)"}"? It disappears from the page when you save.`)) return;
    updateSections(kind, (list) => list.filter((s) => s.id !== section.id));
  };

  const addSection = (kind: LegalPageKind) => {
    const id = newLegalSectionId();
    updateSections(kind, (list) => [...list, { id, icon: "FileText", title: "New Section", content: "", listStyle: "check", highlight: false }]);
    setOpen((o) => ({ ...o, [`${kind}:${id}`]: true }));
  };

  const setAllOpen = (kind: LegalPageKind, value: boolean) => {
    if (!pages) return;
    setOpen((o) => {
      const next = { ...o };
      for (const s of pages[kind].sections) next[`${kind}:${s.id}`] = value;
      return next;
    });
  };

  const restoreDefaults = (kind: LegalPageKind) => {
    if (!confirm(`Replace the text on this tab with the original ${LEGAL_PAGE_LABELS[kind]} wording? SEO settings are kept. Nothing changes on the site until you save.`)) return;
    setPages((prev) => (prev ? { ...prev, [kind]: { ...getLegalPageDefaults(kind), seo: prev[kind].seo } } : prev));
  };

  const save = async (kind: LegalPageKind) => {
    if (!pages || saving) return;
    const page = pages[kind];
    const label = LEGAL_PAGE_LABELS[kind];
    const email = page.contact.email.trim();
    if (email && !EMAIL_RE.test(email)) return showToast("err", "The contact email doesn't look like an email address.");

    setSaving(true);
    try {
      const key = LEGAL_PAGE_KEYS[kind];
      // Re-read the stored block right before writing (same as the FAQ manager): keys this screen does not own are
      // kept, and a save made elsewhere since this screen loaded is not overwritten without asking.
      let base: Record<string, any> = {};
      let latestJson: string | null = null;
      try {
        const latest = await fetch(adminApiUrl("/api/content"), { cache: "no-store" });
        if (latest.ok) {
          const latestData = await latest.json();
          const raw = latestData?.[key];
          latestJson = JSON.stringify(raw ?? null);
          if (raw && typeof raw === "object" && !Array.isArray(raw)) base = raw;
        }
      } catch {}
      if (
        latestJson !== null &&
        latestJson !== storedJson[kind] &&
        !confirm(`The ${label} was changed by someone else after you opened this screen. Save anyway and replace their version?`)
      ) {
        showToast("err", "Not saved. Reload the page to see the latest version.");
        return;
      }

      const value = { ...base, ...page, contact: { ...page.contact, email } };
      const res = await fetch(adminApiUrl("/api/content"), {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ section: key, [key]: value }),
      });
      if (res.ok) {
        setSavedJson((prev) => ({ ...prev, [kind]: JSON.stringify(page) }));
        setStoredJson((prev) => ({ ...prev, [kind]: JSON.stringify(value) }));
        showToast("ok", `${label} saved. The live page is updated.`);
      } else {
        const err = await res.json().catch(() => ({}));
        showToast("err", `Could not save: ${err?.error || `server error ${res.status}`}`);
      }
    } catch {
      showToast("err", "Error saving. Check your connection and try again.");
    } finally {
      setSaving(false);
    }
  };

  if (loadError) {
    return (
      <div className="flex h-64 flex-col items-center justify-center gap-3 text-[#646970]">
        <p className="text-[14px]">Could not load the legal pages, so editing is disabled to protect the saved text.</p>
        <button onClick={() => window.location.reload()} className="bg-white border border-[#2271b1] text-[#2271b1] hover:bg-[#f6f7f7] px-3 py-1 text-[13px] rounded-[3px]">Reload</button>
      </div>
    );
  }
  if (!pages) return <div className="flex h-screen items-center justify-center text-[#646970] font-serif">Loading...</div>;

  const kind = active;
  const page = pages[kind];
  const label = LEGAL_PAGE_LABELS[kind];
  const dirty = isDirty(kind);
  const shownDate = formatLegalDate(page.lastUpdated);
  let titledCount = 0;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-4 mb-2">
        <h1 className="text-[23px] font-normal text-[#1d2327] font-serif m-0">Legal Pages</h1>
      </div>
      <p className="text-[13px] text-[#646970] m-0">
        Edit the Terms of Service and Privacy Policy pages. Each page is saved separately, and the live page updates as soon as you save.
      </p>

      {toast && (
        <div role="status" className={`px-4 py-2 border-l-4 text-[13px] bg-white shadow-sm ${toast.type === "ok" ? "border-[#00a32a]" : "border-[#d63638]"}`}>
          {toast.msg}
        </div>
      )}

      {/* Page tabs */}
      <div className="flex items-end gap-1 border-b border-[#c3c4c7] pt-2" role="tablist" aria-label="Legal pages">
        {KINDS.map((k) => (
          <button
            key={k}
            type="button"
            role="tab"
            aria-selected={active === k}
            onClick={() => setActive(k)}
            className={`-mb-px px-3 py-1.5 text-[14px] font-semibold border border-[#c3c4c7] rounded-t-[3px] transition-colors ${
              active === k ? "bg-[#f0f0f1] border-b-[#f0f0f1] text-[#1d2327]" : "bg-[#dcdcde] text-[#50575e] hover:bg-[#f6f7f7] hover:text-[#1d2327]"
            }`}
          >
            {LEGAL_PAGE_LABELS[k]}
            {isDirty(k) ? <span className="ml-1 text-[#d63638]" title="Unsaved changes">&bull;</span> : null}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6 items-start">
        <div className="lg:col-span-3 space-y-6 min-w-0">
          {/* Hero */}
          <Box title="Page Header">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label htmlFor="legal-title-main" className={LABEL}>Heading</label>
                <input id="legal-title-main" type="text" value={page.titleMain} onChange={(e) => updatePage(kind, { titleMain: e.target.value })} className={INPUT} />
              </div>
              <div>
                <label htmlFor="legal-title-accent" className={LABEL}>Accent word</label>
                <input id="legal-title-accent" type="text" value={page.titleAccent} onChange={(e) => updatePage(kind, { titleAccent: e.target.value })} className={INPUT} />
                <p className={HELP}>Shown after the heading in the brand colour.</p>
              </div>
              <div>
                <label htmlFor="legal-badge" className={LABEL}>Badge text</label>
                <input id="legal-badge" type="text" value={page.badge} onChange={(e) => updatePage(kind, { badge: e.target.value })} className={INPUT} />
              </div>
              <div>
                <span className={LABEL}>Badge icon</span>
                <IconSelector value={page.badgeIcon} onChange={(v) => updatePage(kind, { badgeIcon: v })} align="left" />
              </div>
            </div>
            <p className="text-[13px] text-[#646970] m-0">
              Preview: <span className="font-semibold text-[#1d2327]">{page.titleMain}</span>{" "}
              <span className="font-semibold text-[#2271b1]">{page.titleAccent}</span>
            </p>
            <div>
              <label htmlFor="legal-updated" className={LABEL}>Last updated</label>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  id="legal-updated"
                  type="date"
                  value={/^\d{4}-\d{2}-\d{2}$/.test(page.lastUpdated) ? page.lastUpdated : ""}
                  onChange={(e) => updatePage(kind, { lastUpdated: e.target.value })}
                  className="border border-[#8c8f94] bg-white px-2 py-1 text-[14px] rounded-[3px] focus:border-[#2271b1] outline-none"
                />
                <button type="button" onClick={() => updatePage(kind, { lastUpdated: todayIso() })} className={SECONDARY_BTN}>Today</button>
                {page.lastUpdated ? (
                  <button type="button" onClick={() => updatePage(kind, { lastUpdated: "" })} className="text-[#d63638] hover:underline text-[13px]">Hide the line</button>
                ) : null}
              </div>
              <p className={HELP}>
                {shownDate ? <>Shows as &ldquo;Last updated: {shownDate}&rdquo;.</> : <>The &ldquo;Last updated&rdquo; line is hidden.</>}
              </p>
            </div>
          </Box>

          {/* Sections */}
          <Box
            title={`Sections (${page.sections.length})`}
            actions={
              <>
                <button type="button" onClick={() => setAllOpen(kind, true)} className="text-[#2271b1] hover:underline">Expand all</button>
                <span className="text-[#a7aaad]">|</span>
                <button type="button" onClick={() => setAllOpen(kind, false)} className="text-[#2271b1] hover:underline">Collapse all</button>
              </>
            }
          >
            <label className="flex items-center gap-2 text-[13px] text-[#1d2327]">
              <input type="checkbox" checked={page.numberSections} onChange={(e) => updatePage(kind, { numberSections: e.target.checked })} />
              Number the section titles (1., 2., 3. &hellip;) in their current order
            </label>

            {page.sections.length === 0 ? (
              <p className="text-[13px] text-[#646970] italic m-0">No sections. Until you add one, the page shows the default sections.</p>
            ) : (
              <div className="space-y-2">
                {page.sections.map((section, index) => {
                  const key = `${kind}:${section.id}`;
                  const isOpen = !!open[key];
                  const empty = isEmptyLegalSection(section);
                  const hasTitle = !!section.title.trim();
                  if (hasTitle && !empty) titledCount += 1;
                  const number = page.numberSections && hasTitle && !empty ? `${titledCount}. ` : "";
                  return (
                    <div key={key} className="border border-[#c3c4c7] rounded-sm bg-white">
                      <div className={`flex items-center gap-2 px-3 py-2 bg-[#f6f7f7] ${isOpen ? "border-b border-[#c3c4c7]" : ""}`}>
                        <button
                          type="button"
                          onClick={() => setOpen((o) => ({ ...o, [key]: !o[key] }))}
                          aria-expanded={isOpen}
                          className="flex items-center gap-2 flex-1 min-w-0 text-left"
                        >
                          {isOpen ? <ChevronDown className="w-4 h-4 text-[#50575e] shrink-0" /> : <ChevronRight className="w-4 h-4 text-[#50575e] shrink-0" />}
                          <span className="text-[13px] font-semibold text-[#1d2327] truncate">
                            {number}
                            {hasTitle ? section.title.trim() : <span className="italic font-normal text-[#646970]">(no title)</span>}
                          </span>
                          {section.listStyle === "x" ? <span className={`${TAG} text-[#646970] border-[#dcdcde]`}>Cross bullets</span> : null}
                          {section.highlight ? <span className={`${TAG} text-[#2271b1] border-[#c5d9ed]`}>Highlighted</span> : null}
                          {empty ? <span className={`${TAG} text-[#d63638] border-[#f0c2c3]`}>Empty, not shown</span> : null}
                        </button>
                        <div className="flex items-center gap-0.5 shrink-0">
                          <button type="button" title="Move up" aria-label="Move up" disabled={index === 0} onClick={() => moveSection(kind, index, -1)} className={ICON_BTN}>
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button type="button" title="Move down" aria-label="Move down" disabled={index === page.sections.length - 1} onClick={() => moveSection(kind, index, 1)} className={ICON_BTN}>
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                          <button type="button" title="Delete section" aria-label="Delete section" onClick={() => deleteSection(kind, section)} className="p-1 rounded-[3px] text-[#d63638] hover:bg-[#fcf0f1]">
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {isOpen ? (
                        <div className="p-4 space-y-4">
                          <div className="grid grid-cols-1 md:grid-cols-[220px_1fr] gap-4">
                            <div>
                              <span className={LABEL}>Icon</span>
                              <IconSelector value={section.icon} onChange={(v) => updateSection(kind, section.id, { icon: v })} align="left" />
                            </div>
                            <div>
                              <label htmlFor={`${key}-title`} className={LABEL}>Title</label>
                              <input
                                id={`${key}-title`}
                                type="text"
                                value={section.title}
                                onChange={(e) => updateSection(kind, section.id, { title: e.target.value })}
                                placeholder="Section title"
                                className={INPUT}
                              />
                              {page.numberSections ? <p className={HELP}>Type the title without a number; the number is added automatically.</p> : null}
                            </div>
                          </div>
                          <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
                            <label className="flex items-center gap-2 text-[13px] text-[#1d2327]">
                              <span className="font-bold">List bullets</span>
                              <select
                                value={section.listStyle}
                                onChange={(e) => updateSection(kind, section.id, { listStyle: e.target.value === "x" ? "x" : "check" })}
                                className="border border-[#8c8f94] bg-white px-2 py-1 text-[13px] rounded-[3px] focus:border-[#2271b1] outline-none"
                              >
                                <option value="check">Check marks</option>
                                <option value="x">Crosses (things that are not allowed)</option>
                              </select>
                            </label>
                            <label className="flex items-center gap-2 text-[13px] text-[#1d2327]">
                              <input type="checkbox" checked={section.highlight} onChange={(e) => updateSection(kind, section.id, { highlight: e.target.checked })} />
                              Highlight this card
                            </label>
                          </div>
                          <RichTextEditor
                            label="Content"
                            content={section.content}
                            onChange={(html) => updateSection(kind, section.id, { content: html })}
                          />
                        </div>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            )}

            <div>
              <button type="button" onClick={() => addSection(kind)} className={`${SECONDARY_BTN} inline-flex items-center gap-1`}>
                <Plus className="w-3.5 h-3.5" /> Add Section
              </button>
            </div>
            <p className={HELP}>
              Formatting on the page: bullet lists get the brand check marks (or crosses, see &ldquo;List bullets&rdquo;), Heading 3 makes a
              sub-heading, bold text becomes a label, and a quote block (type &ldquo;&gt;&rdquo; and a space at the start of a line, or use
              &lt;blockquote&gt; in Edit HTML) becomes a bordered note box.
            </p>
          </Box>

          {/* Contact card */}
          <Box title="Contact Card">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label htmlFor="legal-contact-title" className={LABEL}>Title</label>
                <input id="legal-contact-title" type="text" value={page.contact.title} onChange={(e) => updateContact(kind, "title", e.target.value)} className={INPUT} />
              </div>
              <div>
                <label htmlFor="legal-contact-email" className={LABEL}>Email</label>
                <input id="legal-contact-email" type="email" value={page.contact.email} onChange={(e) => updateContact(kind, "email", e.target.value)} className={INPUT} />
              </div>
            </div>
            <div>
              <label htmlFor="legal-contact-text" className={LABEL}>Text</label>
              <textarea id="legal-contact-text" rows={3} value={page.contact.text} onChange={(e) => updateContact(kind, "text", e.target.value)} className={INPUT} />
            </div>
          </Box>

          {/* SEO */}
          <div className="bg-white border border-[#c3c4c7] shadow-sm rounded-sm">
            <div className="px-3 py-2 border-b border-[#c3c4c7] bg-[#f6f7f7]">
              <h2 className="text-[14px] font-semibold text-[#1d2327] m-0">SEO</h2>
            </div>
            <SeoEditor
              key={kind}
              data={page.seo}
              setData={(seo) => updatePage(kind, { seo })}
              pageSlug={kind}
              pageTitle={`${page.titleMain} ${page.titleAccent}`.trim()}
              pageContent={page}
            />
          </div>
        </div>

        {/* Publish */}
        <div className="lg:col-span-1 order-first lg:order-none space-y-6 lg:sticky lg:top-4">
          <div className="bg-white border border-[#c3c4c7] shadow-sm rounded-sm overflow-hidden">
            <div className="px-3 py-2 border-b border-[#c3c4c7] bg-[#f6f7f7]">
              <h2 className="text-[14px] font-semibold text-[#1d2327] m-0">Publish</h2>
            </div>
            <div className="p-4 space-y-2 text-[13px] text-[#1d2327]">
              <p className="m-0">Page: <strong>{label}</strong></p>
              <p className="m-0">
                Status:{" "}
                {dirty ? <span className="font-semibold text-[#d63638]">Unsaved changes</span> : <span className="font-semibold text-[#00a32a]">Saved</span>}
              </p>
              <a
                href={LEGAL_PAGE_PATHS[kind]}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[#2271b1] hover:text-[#135e96] hover:underline"
              >
                View page <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
            <div className="px-3 py-2 bg-[#f6f7f7] border-t border-[#c3c4c7] flex justify-between items-center gap-2">
              <button type="button" onClick={() => restoreDefaults(kind)} className="text-[#d63638] underline text-[13px] text-left">
                Restore default text
              </button>
              <button
                type="button"
                onClick={() => save(kind)}
                disabled={saving}
                className="bg-[#2271b1] text-white px-4 py-1.5 rounded-[3px] text-[13px] font-semibold border border-[#2271b1] hover:bg-[#135e96] disabled:opacity-60 inline-flex items-center gap-1.5 shrink-0"
              >
                {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                {saving ? "Saving..." : "Save"}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
