// Terms of Service (/terms/) and Privacy Policy (/privacy/) content.
//
// Stored in complete_data as `termsPage` / `privacyPage` (edited in Admin > Legal Pages); the
// `seo` key inside each is read by the routes' generateMetadata. Every blank or missing field
// falls back to the defaults below, which are the wording the hand-written pages used, so the
// live pages read the same until someone edits them.
//
// Pure module (no server imports): used by the public pages and by the admin editor.

export type LegalPageKind = "terms" | "privacy";
export type LegalListStyle = "check" | "x";

export interface LegalSection {
  /** Stable key for the admin list (reordering); not shown on the page. */
  id: string;
  /** Lucide icon name shown before the title. */
  icon: string;
  /** Title without its number; the number is added when `numberSections` is on. */
  title: string;
  /** Rich-text HTML from the admin editor (sanitised before it is rendered). */
  content: string;
  /** Bullet icon for the section's lists: a check mark or a cross. */
  listStyle: LegalListStyle;
  /** Highlighted card (brand border / gradient) instead of the plain card. */
  highlight: boolean;
}

export interface LegalContact {
  title: string;
  text: string;
  email: string;
}

export interface LegalPageData {
  badge: string;
  badgeIcon: string;
  /** Heading text before the accent word, e.g. "Terms of". */
  titleMain: string;
  /** Accent-coloured last word of the heading, e.g. "Service". */
  titleAccent: string;
  /** "YYYY-MM-DD". An empty string hides the "Last updated" line. */
  lastUpdated: string;
  /** Prefix section titles with "1.", "2.", ... in their current order. */
  numberSections: boolean;
  sections: LegalSection[];
  contact: LegalContact;
  seo: Record<string, any>;
}

/** complete_data key of each page. */
export const LEGAL_PAGE_KEYS: Record<LegalPageKind, "termsPage" | "privacyPage"> = {
  terms: "termsPage",
  privacy: "privacyPage",
};

export const LEGAL_PAGE_PATHS: Record<LegalPageKind, string> = {
  terms: "/terms/",
  privacy: "/privacy/",
};

export const LEGAL_PAGE_LABELS: Record<LegalPageKind, string> = {
  terms: "Terms of Service",
  privacy: "Privacy Policy",
};

/** Breadcrumb label when the SEO "Breadcrumb title" is empty. */
export const LEGAL_PAGE_BREADCRUMBS: Record<LegalPageKind, string> = {
  terms: "Terms & Conditions",
  privacy: "Privacy Policy",
};

/** <title> when the SEO meta title is empty (what the routes always used). */
export const LEGAL_PAGE_FALLBACK_TITLES: Record<LegalPageKind, string> = {
  terms: "Terms and Conditions",
  privacy: "Privacy Policy",
};

// ── HTML helpers: the same markup the TipTap editor produces, so defaults round-trip unchanged ──

const p = (html: string) => `<p>${html}</p>`;
const h3 = (text: string) => `<h3>${text}</h3>`;
const b = (text: string) => `<strong>${text}</strong>`;
const ul = (...items: string[]) => `<ul>${items.map((item) => `<li><p>${item}</p></li>`).join("")}</ul>`;
const link = (href: string, text: string) => `<a href="${href}">${text}</a>`;
const externalLink = (href: string, text: string) => `<a href="${href}" target="_blank" rel="noopener noreferrer">${text}</a>`;
/** Bordered note box. */
const callout = (html: string) => `<blockquote><p>${html}</p></blockquote>`;
/** Small all-caps disclaimer paragraph. The text itself is upper-case, so it stays that way after an edit
 *  (the editor drops the class, which only adds the smaller size and letter-spacing). */
const caps = (text: string) => `<p class="legal-caps">${text.toUpperCase()}</p>`;

const SITE_LINK = link("https://mohsindesigns.com", "mohsindesigns.com");
const EMAIL = "info@mohsindesigns.com";
const EMAIL_LINK = link(`mailto:${EMAIL}`, EMAIL);

const section = (
  id: string,
  icon: string,
  title: string,
  parts: string[],
  extra: Partial<Pick<LegalSection, "listStyle" | "highlight">> = {}
): LegalSection => ({
  id,
  icon,
  title,
  content: parts.join(""),
  listStyle: extra.listStyle ?? "check",
  highlight: extra.highlight ?? false,
});

const TERMS_DEFAULTS: LegalPageData = {
  badge: "Legal",
  badgeIcon: "FileText",
  titleMain: "Terms of",
  titleAccent: "Service",
  lastUpdated: "2026-12-03",
  numberSections: true,
  sections: [
    section("terms-introduction", "Info", "Introduction", [
      p(`Welcome to Mohsin Designs. These Terms of Service ("Terms") govern your access to and use of the website ${SITE_LINK} and any related services, including our review integration widget, dashboards, and SaaS products (collectively, the "Services") provided by Mohsin Designs ("we," "us," or "our").`),
      p(`By accessing or using the Services, you agree to be bound by these Terms. If you do not agree, do not use the Services.`),
    ]),
    section("terms-definitions", "BookOpen", "Definitions", [
      ul(
        `${b(`"User," "you," or "your"`)} refers to anyone who accesses or uses the Services`,
        `${b(`"Account"`)} means the account you create with us to access certain features`,
        `${b(`"Content"`)} refers to text, images, reviews, data, and other materials displayed via the Services`,
        `${b(`"Google Data"`)} means information accessed from your Google Business Profile through Google APIs`
      ),
    ]),
    section("terms-services", "Briefcase", "Description of Services", [
      p(`We provide:`),
      ul(
        `Web design and development services for clients on a project basis`,
        `Reputation management products, including a widget that displays your authentic Google Business Profile reviews on websites you control`,
        `A SaaS dashboard (in development) for tagging projects to locations and pairing them with Google reviews`
      ),
      p(`Services may evolve, and we may add, modify, or discontinue features at our discretion with reasonable notice.`),
    ]),
    section("terms-eligibility", "UserCheck", "Eligibility and Account Registration", [
      p(`To use certain Services, you must:`),
      ul(
        `Be at least 18 years old`,
        `Have the legal authority to enter into these Terms`,
        `Provide accurate, complete, and current information during registration`,
        `Maintain the security of your account credentials`,
        `Notify us immediately of any unauthorized access`
      ),
      p(`You are responsible for all activity that occurs under your account.`),
    ]),
    section("terms-google-business-profile", "Star", "Google Business Profile Integration", [
      p(`When you connect your Google Business Profile to our Services:`),
      ul(
        `You confirm you are the rightful owner or authorized manager of the Business Profile`,
        `You grant us read-only access to your Business Profile data (reviews, business information, ratings) for the sole purpose of displaying and managing this information through the Services`,
        `We will not modify your Business Profile, post on your behalf, respond to reviews on your behalf, or take any automated actions on your account unless explicitly authorized`,
        `You may revoke access at any time via your Google Account permissions`,
        `Our use of Google user data complies with the Google API Services User Data Policy, including the Limited Use requirements`
      ),
    ]),
    section(
      "terms-acceptable-use",
      "Ban",
      "Acceptable Use",
      [
        p(`You agree NOT to:`),
        ul(
          `Use the Services for any unlawful, fraudulent, or harmful purpose`,
          `Connect Business Profiles you do not own or are not authorized to manage`,
          `Misrepresent reviews, fabricate reviews, or display reviews from businesses without their explicit consent`,
          `Attempt to gain unauthorized access to our systems or other users' data`,
          `Reverse engineer, decompile, or otherwise attempt to extract source code`,
          `Scrape, copy, or harvest data from the Services using automated tools`,
          `Use the Services to spam, harass, or distribute malicious content`,
          `Resell, redistribute, or sublicense the Services without our written permission`,
          `Violate any applicable law, regulation, or third-party rights`
        ),
        p(`We reserve the right to suspend or terminate accounts that violate these rules.`),
      ],
      { listStyle: "x" }
    ),
    section("terms-intellectual-property", "Copyright", "Intellectual Property", [
      h3(`Our IP`),
      p(`The Services, including code, design, logos, trademarks, and documentation, are owned by Mohsin Designs and protected by intellectual property laws. We grant you a limited, non-exclusive, non-transferable license to use the Services in accordance with these Terms.`),
      h3(`Your IP`),
      p(`You retain ownership of content you provide. By submitting content (including connecting your Business Profile), you grant us a non-exclusive license to use, store, display, and process that content as necessary to provide the Services.`),
      h3(`Third-Party IP`),
      p(`The Services display Google Business Profile reviews, which remain the property of their respective authors and Google. Review data is displayed in accordance with Google's policies, including required attribution.`),
    ]),
    section("terms-payment", "CreditCard", "Payment and Subscriptions", [
      p(`For paid Services:`),
      ul(
        `Fees are stated at the time of purchase and may be one-time or recurring`,
        `Payments are processed by third-party providers; we do not store full payment details`,
        `Subscription fees are billed in advance and are non-refundable except as required by law`,
        `We may change pricing with at least 30 days' notice for active subscriptions`,
        `You can cancel anytime; cancellation takes effect at the end of the current billing period`,
        `Failure to pay may result in suspension or termination of Services`
      ),
    ]),
    section("terms-disclaimers", "AlertTriangle", "Disclaimers", [
      caps(`The Services are provided "as is" and "as available" without warranties of any kind, express or implied, including warranties of merchantability, fitness for a particular purpose, and non-infringement.`),
      p(`We do not warrant that:`),
      ul(
        `The Services will be uninterrupted, error-free, or secure`,
        `Google APIs we depend on will remain available or unchanged`,
        `Any specific business outcomes will result from using the Services`
      ),
    ]),
    section("terms-liability", "Shield", "Limitation of Liability", [
      caps(`To the maximum extent permitted by law:`),
      ul(
        `We shall not be liable for indirect, incidental, special, consequential, or punitive damages`,
        `We are not liable for any loss arising from third-party services, including Google APIs`
      ),
      p(`Some jurisdictions do not allow these limitations, so they may not apply to you.`),
    ]),
    section("terms-indemnification", "Gavel", "Indemnification", [
      p(`You agree to indemnify and hold Mohsin Designs harmless from any claims, damages, losses, or expenses (including reasonable legal fees) arising from:`),
      ul(
        `Your use of the Services`,
        `Your violation of these Terms`,
        `Your violation of any third-party rights`,
        `Content you submit or Business Profiles you connect`
      ),
    ]),
    section("terms-termination", "XCircle", "Termination", [
      p(`Either party may terminate this agreement at any time:`),
      ul(
        `You can stop using the Services and delete your account at any time`,
        `We may suspend or terminate your access for violation of these Terms, non-payment, or extended inactivity`
      ),
      p(`Upon termination:`),
      ul(
        `Your access to the Services ends immediately`,
        `We will delete your Google OAuth tokens and cached review data within 30 days`,
        `Provisions that by their nature should survive (IP, liability, indemnification) will continue to apply`
      ),
    ]),
    section("terms-changes", "RefreshCw", "Changes to These Terms", [
      p(`We may update these Terms from time to time. We will post changes here and update the "Last Updated" date. For material changes, we may notify you via email or dashboard notice.`),
      p(`Continued use of the Services after changes constitutes acceptance of the updated Terms.`),
    ]),
    section("terms-governing-law", "Scale", "Governing Law and Disputes", [
      p(`These Terms are governed by the laws of the specific area, without regard to conflict of law principles.`),
      p(`Any disputes arising from these Terms or the Services shall be resolved in the courts. You and Mohsin Designs agree to first attempt to resolve disputes informally by contacting us at ${EMAIL_LINK} before pursuing legal action.`),
    ]),
    section("terms-miscellaneous", "ListChecks", "Miscellaneous", [
      ul(
        `${b(`Entire Agreement:`)} these Terms (with our Privacy Policy) constitute the full agreement between you and us`,
        `${b(`Severability:`)} if any provision is found unenforceable, the remaining provisions remain in effect`,
        `${b(`No Waiver:`)} our failure to enforce any right or provision is not a waiver of that right`,
        `${b(`Assignment:`)} you may not assign these Terms; we may assign them in connection with a merger or sale of the business`,
        `${b(`Force Majeure:`)} neither party is liable for delays caused by events beyond reasonable control (natural disasters, government actions, infrastructure failures)`
      ),
    ]),
  ],
  contact: {
    title: "Contact Us",
    text: "Questions about these Terms? Contact us:",
    email: EMAIL,
  },
  seo: {},
};

const PRIVACY_DEFAULTS: LegalPageData = {
  badge: "Legal",
  badgeIcon: "Shield",
  titleMain: "Privacy",
  titleAccent: "Policy",
  lastUpdated: "2026-12-03",
  numberSections: true,
  sections: [
    section("privacy-introduction", "Info", "Introduction", [
      p(`Mohsin Designs ("we," "our," or "us") operates the website ${SITE_LINK} and provides web design, development, and reputation management services, including a Google reviews integration widget and a project-location-review SaaS platform (collectively, the "Services").`),
      p(`This Privacy Policy explains how we collect, use, store, share, and protect information when you visit our website, use our Services, or connect your Google Business Profile to our platform.`),
      callout(`By using our Services, you agree to the terms of this Privacy Policy.`),
    ]),
    section("privacy-information-we-collect", "Database", "Information We Collect", [
      h3(`2.1 Information You Provide Directly`),
      ul(
        `${b(`Contact information:`)} name, email address, phone number, business name when you contact us or sign up for our Services`,
        `${b(`Account information:`)} login credentials and preferences for our dashboard`,
        `${b(`Communications:`)} messages, support requests, and feedback you send us`,
        `${b(`Payment information:`)} billing details for paid Services (processed by third-party payment providers; we do not store full card numbers)`
      ),
      h3(`2.2 Information from Google Services`),
      p(`When you authorize our platform to access your Google Business Profile via Google OAuth 2.0, we receive:`),
      ul(
        `${b(`Business Profile information:`)} business name, address, phone, category, hours, and website`,
        `${b(`Reviews:`)} review text, reviewer display name, reviewer profile photo, star rating, publish date, and review responses`,
        `${b(`Aggregate metrics:`)} total review count and average rating`,
        `${b(`OAuth refresh tokens:`)} stored encrypted to enable scheduled review fetching on your behalf`
      ),
      p(`We only access data within the scope you explicitly authorize during the Google consent flow. We do not modify your Business Profile, post on your behalf, or take any automated actions on your account.`),
      h3(`2.3 Information Collected Automatically`),
      ul(
        `${b(`Usage data:`)} pages visited, features used, timestamps, referring URLs`,
        `${b(`Device data:`)} browser type, operating system, IP address, screen resolution`,
        `${b(`Cookies and similar technologies:`)} see Section 8, Cookies and Tracking`
      ),
    ]),
    section("privacy-how-we-use", "Settings", "How We Use Your Information", [
      p(`We use collected information to:`),
      ul(
        `Provide, operate, and maintain the Services`,
        `Display your authentic Google reviews on websites and dashboards you control or have authorized`,
        `Refresh and cache your reviews on a scheduled basis (typically weekly)`,
        `Communicate with you about your account, support requests, and Service updates`,
        `Process payments and manage billing`,
        `Improve our Services and develop new features`,
        `Detect, prevent, and address fraud, security issues, and abuse`,
        `Comply with legal obligations`
      ),
    ]),
    section(
      "privacy-google-api-policy",
      "ShieldCheck",
      "Google API Services User Data Policy",
      [
        p(`Our use and transfer to any other app of information received from Google APIs will adhere to the Google API Services User Data Policy, including the Limited Use requirements. Specifically:`),
        ul(
          `We use Google user data only to provide the features you authorized — primarily displaying your Google Business Profile reviews on websites you control`,
          `We do not use Google user data for serving advertisements`,
          `We do not allow humans to read Google user data unless we have obtained your explicit consent, it is required for security, to comply with applicable law, or for internal operations after data has been aggregated and anonymized`,
          `We do not transfer Google user data to third parties except as necessary to provide the Services, comply with law, or as part of a merger or acquisition with continued privacy protection`,
          `We do not sell Google user data`
        ),
      ],
      { highlight: true }
    ),
    section("privacy-storage", "Lock", "How We Store and Protect Data", [
      ul(
        `Data is stored on secure servers with industry-standard encryption (TLS in transit, AES-256 at rest where applicable)`,
        `Google OAuth refresh tokens are stored encrypted and accessed only by authorized server processes`,
        `Access to production data is restricted to authorized personnel under strict need-to-know basis`,
        `We maintain regular security reviews and follow best practices for vulnerability management`
      ),
      p(`While we take reasonable measures to protect your information, no method of transmission or storage is 100% secure. We cannot guarantee absolute security.`),
    ]),
    section("privacy-retention", "Clock", "Data Retention", [
      ul(
        `${b(`Account data:`)} retained while your account is active and for up to 90 days after account closure for backup and dispute resolution`,
        `${b(`Google Business Profile data and reviews:`)} cached for the duration of your connection; deleted within 30 days of you disconnecting your Google account or closing your account`,
        `${b(`OAuth refresh tokens:`)} deleted immediately upon disconnection or revocation`,
        `${b(`Billing records:`)} retained as required by tax and accounting laws (typically 7 years)`,
        `${b(`Logs and analytics:`)} retained for up to 12 months`
      ),
    ]),
    section("privacy-sharing", "Share2", "Sharing Your Information", [
      p(`We do not sell your personal information. We share data only in these circumstances:`),
      ul(
        `${b(`Service providers:`)} trusted third parties who help us operate our Services (hosting, email delivery, payment processing, analytics) under confidentiality agreements`,
        `${b(`Legal requirements:`)} when required by law, court order, or government request`,
        `${b(`Business transfers:`)} in connection with a merger, acquisition, or sale of assets, with continued privacy protection`,
        `${b(`With your consent:`)} when you explicitly authorize sharing`
      ),
    ]),
    section("privacy-cookies", "Cookie", "Cookies and Tracking", [
      p(`We use cookies and similar technologies to:`),
      ul(
        `Keep you signed in`,
        `Remember your preferences`,
        `Measure how the Services are used`,
        `Improve security`
      ),
      p(`You can control cookies through your browser settings. Disabling cookies may affect some Service functionality.`),
    ]),
    section("privacy-your-rights", "UserCheck", "Your Rights and Choices", [
      p(`You have the right to:`),
      ul(
        `Access the personal information we hold about you`,
        `Correct inaccurate information`,
        `Delete your account and associated data`,
        `Revoke Google access at any time from your Google Account permissions page. Once revoked, we will stop accessing your Google Business Profile and delete cached data within 30 days`,
        `Export your data in a portable format`,
        `Object to certain processing`,
        `Withdraw consent for processing based on consent`
      ),
      callout(`To exercise these rights, email us at ${EMAIL_LINK}.`),
    ]),
    section("privacy-children", "Baby", "Children's Privacy", [
      p(`Our Services are not intended for individuals under 18 years of age. We do not knowingly collect personal information from children. If you believe a child has provided us information, please contact us and we will delete it.`),
    ]),
    section("privacy-international", "Globe", "International Data Transfers", [
      p(`Our servers may be located in many countries, including the United States and Singapore. By using our Services, you consent to the transfer of your information to these locations, which may have different data protection laws than your country.`),
    ]),
    section("privacy-third-party", "ExternalLink", "Third-Party Services", [
      p(`Our Services integrate with third-party services including Google (Business Profile, OAuth). These services have their own privacy policies, which we encourage you to review:`),
      ul(externalLink("https://policies.google.com/privacy", "Google Privacy Policy")),
      p(`We are not responsible for the privacy practices of third-party services.`),
    ]),
    section("privacy-changes", "RefreshCw", "Changes to This Privacy Policy", [
      p(`We may update this Privacy Policy from time to time. We will notify you of material changes by posting the new policy on this page and updating the "Last Updated" date. For significant changes, we may also notify you by email.`),
      p(`Your continued use of the Services after changes constitutes acceptance of the updated policy.`),
    ]),
  ],
  contact: {
    title: "Contact Us",
    text: "If you have any questions, concerns, or requests regarding this Privacy Policy or our data practices, please contact us. We aim to respond to all inquiries within 7 business days.",
    email: EMAIL,
  },
  seo: {},
};

const DEFAULTS: Record<LegalPageKind, LegalPageData> = {
  terms: TERMS_DEFAULTS,
  privacy: PRIVACY_DEFAULTS,
};

/** A fresh (deep) copy of a page's default content. */
export function getLegalPageDefaults(kind: LegalPageKind): LegalPageData {
  const def = DEFAULTS[kind];
  return {
    ...def,
    sections: def.sections.map((s) => ({ ...s })),
    contact: { ...def.contact },
    seo: { ...def.seo },
  };
}

export function newLegalSectionId(): string {
  return `s-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

const isObject = (v: unknown): v is Record<string, any> => !!v && typeof v === "object" && !Array.isArray(v);
const text = (v: unknown, fallback: string) => (typeof v === "string" && v.trim() ? v : fallback);

/**
 * Stored page (complete_data.termsPage / privacyPage, possibly missing or partial) merged over the
 * defaults. Blank text falls back to the default; `lastUpdated: ""` is kept (it hides the line);
 * a missing or empty sections list falls back to the default sections.
 */
export function mergeLegalPage(kind: LegalPageKind, stored: unknown): LegalPageData {
  const def = getLegalPageDefaults(kind);
  const src = isObject(stored) ? stored : {};
  const contact = isObject(src.contact) ? src.contact : {};

  const seen = new Set<string>();
  const sections: LegalSection[] = (Array.isArray(src.sections) ? src.sections : [])
    .filter(isObject)
    .map((s, i): LegalSection => {
      let id = typeof s.id === "string" && s.id.trim() ? s.id.trim() : `section-${i + 1}`;
      while (seen.has(id)) id = `${id}-${i + 1}`;
      seen.add(id);
      return {
        id,
        icon: typeof s.icon === "string" ? s.icon : "",
        title: typeof s.title === "string" ? s.title : "",
        content: typeof s.content === "string" ? s.content : "",
        listStyle: s.listStyle === "x" ? "x" : "check",
        highlight: s.highlight === true,
      };
    });

  return {
    badge: text(src.badge, def.badge),
    badgeIcon: text(src.badgeIcon, def.badgeIcon),
    titleMain: text(src.titleMain, def.titleMain),
    titleAccent: text(src.titleAccent, def.titleAccent),
    lastUpdated: typeof src.lastUpdated === "string" ? src.lastUpdated.trim() : def.lastUpdated,
    numberSections: typeof src.numberSections === "boolean" ? src.numberSections : def.numberSections,
    sections: sections.length > 0 ? sections : def.sections,
    contact: {
      title: text(contact.title, def.contact.title),
      text: text(contact.text, def.contact.text),
      email: text(contact.email, def.contact.email).trim(),
    },
    seo: isObject(src.seo) ? src.seo : {},
  };
}

/** "2026-12-03" -> "December 3, 2026" (no timezone shift). Other non-empty text is shown as typed. */
export function formatLegalDate(value: string): string {
  const v = (value || "").trim();
  if (!v) return "";
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v);
  if (!m) return v;
  const date = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  if (Number.isNaN(date.getTime())) return v;
  return date.toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" });
}

/** True when a section has nothing to show (no title and no text/media); such sections are skipped on the page. */
export function isEmptyLegalSection(s: Pick<LegalSection, "title" | "content">): boolean {
  if (s.title.trim()) return false;
  const html = s.content || "";
  if (/<(img|iframe|video|table)\b/i.test(html)) return false;
  return !html.replace(/<[^>]*>/g, "").replace(/&nbsp;/g, " ").trim();
}
