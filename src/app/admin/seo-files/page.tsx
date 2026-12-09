"use client";

import { Suspense, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useSearchParams } from "next/navigation";
import { AlertCircle, AlertTriangle, ArrowDown, ArrowUp, CheckCircle2, Copy, ExternalLink, Loader2, Save } from "lucide-react";
import { adminApiUrl } from "@/lib/adminApi";
import {
  LLMS_SECTIONS,
  NOINDEX_ROBOTS_TXT,
  addDisallowRule,
  checkRobotsTxt,
  type LlmsBuildResult,
  type LlmsConfig,
  type LlmsSectionKey,
  type RobotsConfig,
} from "@/lib/seoFiles";

type Tab = "robots" | "llms";
const TABS: { id: Tab; label: string; path: string }[] = [
  { id: "robots", label: "robots.txt", path: "/robots.txt" },
  { id: "llms", label: "llms.txt", path: "/llms.txt" },
];

interface Loaded {
  robots: RobotsConfig;
  llms: LlmsConfig;
  defaults: { robotsText: string; llms: LlmsConfig };
  globalNoIndex: boolean;
  baseUrl: string;
  canEdit: boolean;
}

const INPUT = "w-full border border-[#8c8f94] bg-white px-3 py-1.5 text-[14px] rounded-[3px] focus:border-[#2271b1] outline-none disabled:bg-[#f6f7f7] disabled:text-[#50575e]";
const CODE = "w-full border border-[#8c8f94] bg-white px-3 py-2 font-mono text-[13px] leading-[1.55] rounded-[3px] focus:border-[#2271b1] outline-none disabled:bg-[#f6f7f7] disabled:text-[#50575e]";
const LABEL = "text-[13px] font-bold text-[#1d2327] block mb-1";
const HELP = "text-[12px] text-[#646970] mt-1 mb-0";
const SECONDARY_BTN = "bg-white border border-[#2271b1] text-[#2271b1] hover:bg-[#f6f7f7] hover:text-[#135e96] hover:border-[#135e96] px-2 py-1 text-[13px] rounded-[3px] transition-colors disabled:opacity-50";
const ICON_BTN = "p-1 rounded-[3px] text-[#50575e] hover:bg-[#dcdcde] hover:text-[#1d2327] disabled:opacity-30 disabled:hover:bg-transparent";

/** What decides "unsaved changes": the settings without the saved-by stamp. */
const fingerprint = (config: RobotsConfig | LlmsConfig) => {
  const { updatedAt, updatedBy, ...rest } = config;
  return JSON.stringify(rest);
};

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

function ModeChoice({ name, value, options, onChange }: {
  name: string;
  value: string;
  options: { value: string; title: string; text: string }[];
  onChange: (value: string) => void;
}) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-3" role="radiogroup">
      {options.map((o) => (
        <label
          key={o.value}
          className={`flex gap-3 p-3 border rounded-[3px] cursor-pointer ${value === o.value ? "border-[#2271b1] bg-[#f0f6fc] shadow-[0_0_0_1px_#2271b1]" : "border-[#c3c4c7] bg-white hover:border-[#8c8f94]"}`}
        >
          <input type="radio" name={name} value={o.value} checked={value === o.value} onChange={() => onChange(o.value)} className="mt-1" />
          <span>
            <span className="block text-[14px] font-semibold text-[#1d2327]">{o.title}</span>
            <span className="block text-[13px] text-[#50575e] mt-0.5">{o.text}</span>
          </span>
        </label>
      ))}
    </div>
  );
}

function Notice({ tone, children }: { tone: "warning" | "info" | "error"; children: ReactNode }) {
  const color = tone === "error" ? "border-[#d63638]" : tone === "warning" ? "border-[#dba617]" : "border-[#72aee6]";
  return <div className={`bg-white border-l-4 ${color} shadow-sm px-4 py-2.5 text-[13px] text-[#1d2327]`}>{children}</div>;
}

// useSearchParams() needs a Suspense boundary, or the production build can't prerender this page.
export default function SeoFilesAdmin() {
  return (
    <Suspense fallback={<div className="flex h-screen items-center justify-center text-[#646970] font-serif">Loading...</div>}>
      <SeoFilesEditor />
    </Suspense>
  );
}

function SeoFilesEditor() {
  // ?tab=robots / ?tab=llms (the sidebar sub-links) opens that tab.
  const searchParams = useSearchParams();
  const requestedTab = TABS.find((t) => t.id === searchParams.get("tab"))?.id ?? null;
  const [active, setActive] = useState<Tab>(requestedTab ?? "robots");
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [loadError, setLoadError] = useState("");
  const [robots, setRobots] = useState<RobotsConfig | null>(null);
  const [llms, setLlms] = useState<LlmsConfig | null>(null);
  const [saved, setSaved] = useState<{ robots: string; llms: string }>({ robots: "", llms: "" });
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<{ type: "ok" | "err"; msg: string } | null>(null);
  const [blockPath, setBlockPath] = useState("");
  const [preview, setPreview] = useState<LlmsBuildResult | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState("");
  const previewAbort = useRef<AbortController | null>(null);

  useEffect(() => {
    if (requestedTab) setActive(requestedTab);
  }, [requestedTab]);

  const showToast = (type: "ok" | "err", msg: string) => {
    setToast({ type, msg });
    setTimeout(() => setToast(null), type === "err" ? 6000 : 3000);
  };

  useEffect(() => {
    fetch(adminApiUrl("/api/admin/seo-files"), { cache: "no-store" })
      .then(async (res) => {
        const json = await res.json().catch(() => null);
        if (!res.ok || !json) throw new Error(json?.error || `Request failed (${res.status})`);
        return json as Loaded;
      })
      .then((json) => {
        setLoaded(json);
        setRobots(json.robots);
        setLlms(json.llms);
        setSaved({ robots: fingerprint(json.robots), llms: fingerprint(json.llms) });
      })
      .catch((err) => setLoadError(err?.message || "Could not load the settings"));
  }, []);

  const dirty = {
    robots: !!robots && fingerprint(robots) !== saved.robots,
    llms: !!llms && fingerprint(llms) !== saved.llms,
  };
  const anyDirty = dirty.robots || dirty.llms;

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

  // llms.txt preview of the unsaved settings, rebuilt by the server shortly after each edit.
  const llmsKey = llms ? fingerprint(llms) : "";
  useEffect(() => {
    if (!llms) return;
    const timer = setTimeout(() => {
      previewAbort.current?.abort();
      const controller = new AbortController();
      previewAbort.current = controller;
      setPreviewLoading(true);
      fetch(adminApiUrl("/api/admin/seo-files"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ file: "llms", config: llms }),
        signal: controller.signal,
      })
        .then(async (res) => {
          const json = await res.json().catch(() => null);
          if (!res.ok || !json) throw new Error(json?.error || "Preview failed");
          setPreview(json);
          setPreviewError("");
        })
        .catch((err) => {
          if (err?.name !== "AbortError") setPreviewError(err?.message || "Preview failed");
        })
        .finally(() => {
          if (previewAbort.current === controller) setPreviewLoading(false);
        });
    }, 600);
    return () => clearTimeout(timer);
    // Keyed on the settings' content (llmsKey), not the object, so a re-render alone doesn't refetch.
  }, [llmsKey]);

  const robotsText = useMemo(() => {
    if (!robots || !loaded) return "";
    return robots.mode === "custom" ? robots.customText : loaded.defaults.robotsText;
  }, [robots, loaded]);
  const robotsIssues = useMemo(() => (loaded ? checkRobotsTxt(robotsText, loaded.baseUrl) : []), [robotsText, loaded]);
  const robotsErrors = robotsIssues.filter((i) => i.level === "error");

  if (loadError) {
    return (
      <div className="flex h-64 flex-col items-center justify-center gap-3 text-[#646970]">
        <p className="text-[14px]">Could not load the SEO files ({loadError}), so editing is disabled.</p>
        <button onClick={() => window.location.reload()} className={SECONDARY_BTN}>Reload</button>
      </div>
    );
  }
  if (!loaded || !robots || !llms) return <div className="flex h-screen items-center justify-center text-[#646970] font-serif">Loading...</div>;

  const canEdit = loaded.canEdit;
  const tab = TABS.find((t) => t.id === active)!;
  const current = active === "robots" ? robots : llms;

  const updateLlms = (patch: Partial<LlmsConfig>) => setLlms((prev) => (prev ? { ...prev, ...patch } : prev));
  const updateSection = (key: LlmsSectionKey, patch: { heading?: string; enabled?: boolean }) =>
    updateLlms({ sections: llms.sections.map((s) => (s.key === key ? { ...s, ...patch } : s)) });
  const moveSection = (index: number, delta: number) => {
    const next = [...llms.sections];
    const target = index + delta;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    updateLlms({ sections: next });
  };

  const save = async () => {
    if (active === "robots" && robots.mode === "custom" && robotsErrors.length) {
      const ok = window.confirm(
        `The checker found ${robotsErrors.length} problem${robotsErrors.length === 1 ? "" : "s"} in these rules:\n\n` +
          robotsErrors.map((e) => `- ${e.line ? `Line ${e.line}: ` : ""}${e.message}`).join("\n") +
          "\n\nSave anyway?"
      );
      if (!ok) return;
    }
    setSaving(true);
    try {
      const res = await fetch(adminApiUrl("/api/admin/seo-files"), {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ file: active, config: current }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json) throw new Error(json?.error || "Save failed");
      // The saved settings become the new baseline for "unsaved changes" and "Discard changes".
      if (active === "robots") {
        setRobots(json.robots);
        setLoaded((prev) => (prev ? { ...prev, robots: json.robots } : prev));
        setSaved((s) => ({ ...s, robots: fingerprint(json.robots) }));
      } else {
        setLlms(json.llms);
        setLoaded((prev) => (prev ? { ...prev, llms: json.llms } : prev));
        setSaved((s) => ({ ...s, llms: fingerprint(json.llms) }));
      }
      showToast("ok", `${tab.label} saved. The live file shows it now; crawlers may take a few minutes to pick it up.`);
    } catch (err: any) {
      showToast("err", err?.message || "Save failed. Try again.");
    } finally {
      setSaving(false);
    }
  };

  const discard = () => {
    if (!window.confirm(`Discard your unsaved changes to ${tab.label}?`)) return;
    if (active === "robots") setRobots(loaded.robots);
    else setLlms(loaded.llms);
  };

  const setRobotsMode = (mode: string) => {
    if (mode === "custom" && !robots.customText.trim()) {
      setRobots({ ...robots, mode: "custom", customText: loaded.defaults.robotsText });
    } else {
      setRobots({ ...robots, mode: mode === "custom" ? "custom" : "auto" });
    }
  };

  const setLlmsMode = (mode: string) => {
    if (mode === "custom" && !llms.customText.trim() && preview?.text) {
      updateLlms({ mode: "custom", customText: preview.text });
    } else {
      updateLlms({ mode: mode === "custom" ? "custom" : "auto" });
    }
  };

  const addBlockedPath = () => {
    const next = addDisallowRule(robots.customText, blockPath);
    if (next === robots.customText) {
      showToast("err", blockPath.trim() ? "That path is already blocked." : "Type a path first, e.g. /private/");
      return;
    }
    setRobots({ ...robots, customText: next });
    setBlockPath("");
  };

  const copyPreview = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      showToast("ok", "Copied.");
    } catch {
      showToast("err", "Could not copy. Select the text and copy it instead.");
    }
  };

  const lastSaved = current.updatedAt
    ? `${new Date(current.updatedAt).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" })}${current.updatedBy ? ` by ${current.updatedBy}` : ""}`
    : "Never (using the defaults)";

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-4 mb-2">
        <h1 className="text-[23px] font-normal text-[#1d2327] font-serif m-0">SEO Files</h1>
      </div>
      <p className="text-[13px] text-[#646970] m-0 max-w-3xl">
        <strong>robots.txt</strong> tells search engines and AI crawlers which parts of the site they may visit.{" "}
        <strong>llms.txt</strong> gives AI tools such as ChatGPT, Claude and Perplexity a short guide to the business and a list of every page.
        Changes go live as soon as you save.
      </p>

      {toast && (
        <div role="status" className={`px-4 py-2 border-l-4 text-[13px] bg-white shadow-sm ${toast.type === "ok" ? "border-[#00a32a]" : "border-[#d63638]"}`}>
          {toast.msg}
        </div>
      )}
      {!canEdit && (
        <Notice tone="info">
          You can view these files but not change them. Ask an administrator to give your role the <strong>SEO &rarr; Update</strong> permission.
        </Notice>
      )}

      <div className="flex items-end gap-1 border-b border-[#c3c4c7] pt-2" role="tablist" aria-label="SEO files">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={active === t.id}
            onClick={() => setActive(t.id)}
            className={`-mb-px px-3 py-1.5 text-[14px] font-semibold font-mono border border-[#c3c4c7] rounded-t-[3px] transition-colors ${
              active === t.id ? "bg-[#f0f0f1] border-b-[#f0f0f1] text-[#1d2327]" : "bg-[#dcdcde] text-[#50575e] hover:bg-[#f6f7f7] hover:text-[#1d2327]"
            }`}
          >
            {t.label}
            {dirty[t.id] ? <span className="ml-1 text-[#d63638]" title="Unsaved changes">&bull;</span> : null}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6 items-start">
        <fieldset disabled={!canEdit} className="lg:col-span-3 space-y-6 min-w-0 m-0 p-0 border-0">
          {active === "robots" ? (
            <>
              {loaded.globalNoIndex && (
                <Notice tone="warning">
                  <strong>Settings &rarr; &ldquo;Discourage search engines&rdquo; is on</strong>, so robots.txt is currently serving{" "}
                  <code>{NOINDEX_ROBOTS_TXT.trim().replace("\n", " / ")}</code> and blocking every crawler, whatever is set here. Turn it off in Settings to use these rules.
                </Notice>
              )}

              <Box title="How robots.txt is built">
                <ModeChoice
                  name="robots-mode"
                  value={robots.mode}
                  onChange={setRobotsMode}
                  options={[
                    { value: "auto", title: "Default rules (recommended)", text: "Every public page can be crawled; the dashboard and API are blocked; SEO and AI crawlers are welcome. Kept up to date with the site." },
                    { value: "custom", title: "Custom rules", text: "Write the rules yourself, for example to block a folder or a particular crawler. Starts from the default rules." },
                  ]}
                />
              </Box>

              {robots.mode === "auto" ? (
                <Box title="Default rules" actions={<span className="text-[#646970]">Read only</span>}>
                  <pre className="m-0 max-h-[420px] overflow-auto bg-[#f6f7f7] border border-[#dcdcde] rounded-[3px] p-3 font-mono text-[13px] leading-[1.55] text-[#1d2327] whitespace-pre-wrap">{loaded.defaults.robotsText}</pre>
                  <p className={HELP}>To change these, choose &ldquo;Custom rules&rdquo; above.</p>
                </Box>
              ) : (
                <Box
                  title="Your rules"
                  actions={
                    <button
                      type="button"
                      className="text-[#2271b1] hover:underline disabled:opacity-50"
                      onClick={() => {
                        if (robots.customText.trim() && robots.customText !== loaded.defaults.robotsText && !window.confirm("Replace your rules with the default rules?")) return;
                        setRobots({ ...robots, customText: loaded.defaults.robotsText });
                      }}
                    >
                      Reset to the default rules
                    </button>
                  }
                >
                  <div>
                    <label htmlFor="robots-text" className="sr-only">robots.txt rules</label>
                    <textarea
                      id="robots-text"
                      value={robots.customText}
                      onChange={(e) => setRobots({ ...robots, customText: e.target.value })}
                      rows={22}
                      spellCheck={false}
                      className={CODE}
                    />
                    <p className={HELP}>
                      Each group starts with <code>User-agent:</code> (a crawler name, or <code>*</code> for all) followed by <code>Allow:</code> / <code>Disallow:</code> paths. Lines starting with <code>#</code> are comments.
                    </p>
                  </div>
                  <div>
                    <label htmlFor="robots-block" className={LABEL}>Block a page or folder for all crawlers</label>
                    <div className="flex flex-wrap gap-2">
                      <input
                        id="robots-block"
                        type="text"
                        value={blockPath}
                        onChange={(e) => setBlockPath(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            addBlockedPath();
                          }
                        }}
                        placeholder="/thank-you/"
                        className={`${INPUT} max-w-xs font-mono`}
                      />
                      <button type="button" onClick={addBlockedPath} className={SECONDARY_BTN}>Add rule</button>
                    </div>
                    <p className={HELP}>Adds <code>Disallow: /thank-you/</code> under <code>User-agent: *</code>. A folder path blocks everything inside it.</p>
                  </div>
                </Box>
              )}

              <Box title="Check">
                {robotsIssues.length === 0 ? (
                  <p className="m-0 flex items-center gap-2 text-[13px] text-[#00a32a]"><CheckCircle2 className="w-4 h-4" /> No problems found.</p>
                ) : (
                  <ul className="m-0 p-0 list-none space-y-2">
                    {robotsIssues.map((issue, i) => (
                      <li key={i} className="flex items-start gap-2 text-[13px] text-[#1d2327]">
                        {issue.level === "error" ? <AlertCircle className="w-4 h-4 text-[#d63638] shrink-0 mt-0.5" /> : <AlertTriangle className="w-4 h-4 text-[#dba617] shrink-0 mt-0.5" />}
                        <span>{issue.line ? <strong>Line {issue.line}: </strong> : null}{issue.message}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </Box>
            </>
          ) : (
            <>
              <Box title="How llms.txt is built">
                <ModeChoice
                  name="llms-mode"
                  value={llms.mode}
                  onChange={setLlmsMode}
                  options={[
                    { value: "auto", title: "Auto-generate (recommended)", text: "Lists every published page, service, location, case study and blog post. New content is added by itself as soon as it is published." },
                    { value: "custom", title: "Write it myself", text: "Serve exactly the text you write. Nothing is added automatically, so new pages must be added by hand." },
                  ]}
                />
              </Box>

              {llms.mode === "auto" ? (
                <>
                  <Box title="Heading">
                    <div>
                      <label htmlFor="llms-title" className={LABEL}>Site name</label>
                      <input id="llms-title" type="text" value={llms.title} onChange={(e) => updateLlms({ title: e.target.value })} className={INPUT} />
                      <p className={HELP}>The first line of the file.</p>
                    </div>
                    <div>
                      <label htmlFor="llms-summary" className={LABEL}>Summary</label>
                      <textarea id="llms-summary" value={llms.summary} onChange={(e) => updateLlms({ summary: e.target.value })} rows={3} className={INPUT} />
                      <p className={HELP}>One or two sentences saying what the business does. AI tools read this first.</p>
                    </div>
                  </Box>

                  <Box title="About the business">
                    <div>
                      <label htmlFor="llms-intro" className="sr-only">About the business</label>
                      <textarea id="llms-intro" value={llms.intro} onChange={(e) => updateLlms({ intro: e.target.value })} rows={16} spellCheck={false} className={CODE} />
                      <p className={HELP}>
                        Shown before the page lists: business details, and guidance for AI tools on how to describe the business. Written in Markdown: <code>## Heading</code> for a heading, <code>- item</code> for a list.
                      </p>
                    </div>
                  </Box>

                  <Box title="Page lists" actions={<span className="text-[#646970]">{preview ? `${preview.total} links in total` : ""}</span>}>
                    <p className="text-[13px] text-[#50575e] m-0">
                      Built from the live site each time the file is opened. Untick a list to leave it out, rename its heading, or change the order with the arrows.
                    </p>
                    <ul className="m-0 p-0 list-none divide-y divide-[#f0f0f1] border border-[#dcdcde] rounded-[3px]">
                      {llms.sections.map((s, i) => {
                        const info = LLMS_SECTIONS.find((x) => x.key === s.key);
                        const count = preview?.counts?.[s.key];
                        return (
                          <li key={s.key} className={`flex flex-wrap items-start gap-3 p-3 ${s.enabled ? "bg-white" : "bg-[#f6f7f7]"}`}>
                            <input
                              type="checkbox"
                              checked={s.enabled}
                              onChange={(e) => updateSection(s.key, { enabled: e.target.checked })}
                              aria-label={`Include ${s.heading}`}
                              className="mt-2 w-4 h-4"
                            />
                            <div className="flex-1 min-w-[220px]">
                              <input
                                type="text"
                                value={s.heading}
                                onChange={(e) => updateSection(s.key, { heading: e.target.value })}
                                aria-label="Heading"
                                className={`${INPUT} font-semibold`}
                              />
                              <p className={HELP}>{info?.help}</p>
                            </div>
                            <span className="mt-1.5 text-[12px] text-[#50575e] whitespace-nowrap w-20 text-right">
                              {s.enabled ? (count === undefined ? "…" : `${count} link${count === 1 ? "" : "s"}`) : "Off"}
                            </span>
                            <span className="flex flex-col">
                              <button type="button" onClick={() => moveSection(i, -1)} disabled={i === 0} className={ICON_BTN} aria-label={`Move ${s.heading} up`}><ArrowUp className="w-4 h-4" /></button>
                              <button type="button" onClick={() => moveSection(i, 1)} disabled={i === llms.sections.length - 1} className={ICON_BTN} aria-label={`Move ${s.heading} down`}><ArrowDown className="w-4 h-4" /></button>
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                  </Box>

                  <Box title="Leave out">
                    <div>
                      <label htmlFor="llms-exclude" className={LABEL}>Pages to leave out</label>
                      <textarea
                        id="llms-exclude"
                        value={llms.excludeUrls.join("\n")}
                        onChange={(e) => updateLlms({ excludeUrls: e.target.value.split("\n") })}
                        rows={5}
                        spellCheck={false}
                        placeholder={"/careers/\n/blogs/old-announcement/\n/usa/texas/*"}
                        className={CODE}
                      />
                      <p className={HELP}>
                        One address per line, as a path (<code>/careers/</code>) or a full link. End a line with <code>*</code> to leave out everything under a path.
                        Drafts, trashed items and anything set to noindex are already left out.
                      </p>
                    </div>
                    <label className="flex items-center gap-2 text-[13px] text-[#1d2327]">
                      <input type="checkbox" checked={llms.includeNoindex} onChange={(e) => updateLlms({ includeNoindex: e.target.checked })} className="w-4 h-4" />
                      Also list pages set to &ldquo;noindex&rdquo; in their SEO settings
                    </label>
                  </Box>

                  <Box title="Closing section">
                    <div>
                      <label htmlFor="llms-footer" className="sr-only">Closing section</label>
                      <textarea id="llms-footer" value={llms.footer} onChange={(e) => updateLlms({ footer: e.target.value })} rows={8} spellCheck={false} className={CODE} />
                      <p className={HELP}>Shown after the page lists, for example contact details. Markdown, like the section above.</p>
                    </div>
                  </Box>
                </>
              ) : (
                <Box
                  title="Your llms.txt"
                  actions={
                    <button
                      type="button"
                      className="text-[#2271b1] hover:underline disabled:opacity-50"
                      onClick={async () => {
                        if (llms.customText.trim() && !window.confirm("Replace your text with the auto-generated file?")) return;
                        try {
                          const res = await fetch(adminApiUrl("/api/admin/seo-files"), {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({ file: "llms", config: { ...llms, mode: "auto" } }),
                          });
                          const json = await res.json();
                          if (!res.ok) throw new Error(json?.error);
                          updateLlms({ customText: json.text });
                        } catch {
                          showToast("err", "Could not build the file. Try again.");
                        }
                      }}
                    >
                      Start from the auto-generated file
                    </button>
                  }
                >
                  <div>
                    <label htmlFor="llms-custom" className="sr-only">llms.txt text</label>
                    <textarea id="llms-custom" value={llms.customText} onChange={(e) => updateLlms({ customText: e.target.value })} rows={30} spellCheck={false} className={CODE} />
                    <p className={HELP}>
                      Served exactly as written. Format: <code># Site name</code>, then <code>&gt; summary</code>, then <code>## Section</code> headings with <code>- [Page title](https://link): description</code> lines.
                    </p>
                  </div>
                </Box>
              )}
            </>
          )}
        </fieldset>

        <div className="lg:col-span-1 order-first lg:order-none space-y-6 lg:sticky lg:top-4">
          <div className="bg-white border border-[#c3c4c7] shadow-sm rounded-sm overflow-hidden">
            <div className="px-3 py-2 border-b border-[#c3c4c7] bg-[#f6f7f7]">
              <h2 className="text-[14px] font-semibold text-[#1d2327] m-0">Publish</h2>
            </div>
            <div className="p-4 space-y-2 text-[13px] text-[#1d2327]">
              <p className="m-0">File: <strong className="font-mono">{tab.label}</strong></p>
              <p className="m-0">
                Status:{" "}
                {dirty[active] ? <span className="font-semibold text-[#d63638]">Unsaved changes</span> : <span className="font-semibold text-[#00a32a]">Saved</span>}
              </p>
              <p className="m-0">Mode: <strong>{current.mode === "custom" ? (active === "robots" ? "Custom rules" : "Written by hand") : active === "robots" ? "Default rules" : "Auto-generated"}</strong></p>
              <p className="m-0 text-[#50575e]">Last saved: {lastSaved}</p>
              <a href={tab.path} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-[#2271b1] hover:text-[#135e96] hover:underline">
                View live file <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
            {canEdit && (
              <div className="px-3 py-2 bg-[#f6f7f7] border-t border-[#c3c4c7] flex justify-between items-center gap-2">
                <button type="button" onClick={discard} disabled={!dirty[active]} className="text-[#d63638] underline text-[13px] text-left disabled:opacity-40 disabled:no-underline">
                  Discard changes
                </button>
                <button
                  type="button"
                  onClick={save}
                  disabled={saving || !dirty[active]}
                  className="bg-[#2271b1] text-white px-4 py-1.5 rounded-[3px] text-[13px] font-semibold border border-[#2271b1] hover:bg-[#135e96] disabled:opacity-60 inline-flex items-center gap-1.5 shrink-0"
                >
                  {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                  Save
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Preview of what will be served after saving */}
      <Box
        title={dirty[active] ? "Preview (after you save)" : "Preview (live)"}
        actions={
          <>
            {active === "llms" && previewLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin text-[#646970]" /> : null}
            <button
              type="button"
              onClick={() => copyPreview(active === "robots" ? (loaded.globalNoIndex ? NOINDEX_ROBOTS_TXT : robotsText) : preview?.text || "")}
              className="inline-flex items-center gap-1 text-[#2271b1] hover:underline"
            >
              <Copy className="w-3.5 h-3.5" /> Copy
            </button>
          </>
        }
      >
        {active === "llms" && previewError ? <Notice tone="error">Preview failed: {previewError}</Notice> : null}
        <pre className="m-0 max-h-[560px] overflow-auto bg-[#f6f7f7] border border-[#dcdcde] rounded-[3px] p-3 font-mono text-[12.5px] leading-[1.55] text-[#1d2327] whitespace-pre-wrap break-words">
          {active === "robots" ? (loaded.globalNoIndex ? NOINDEX_ROBOTS_TXT : robotsText) : preview?.text ?? "Building preview…"}
        </pre>
      </Box>
    </div>
  );
}
