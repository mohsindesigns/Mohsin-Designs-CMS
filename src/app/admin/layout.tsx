"use client";

import { useState, useEffect } from "react";
import Link from "@/components/ui/Link";
import { usePathname, useRouter } from "next/navigation";
import { motion, AnimatePresence, MotionGlobalConfig } from "framer-motion";
import {
  LayoutDashboard, FileText, Briefcase, Star,
  CircleHelp, ImageIcon, Phone, Settings, LogOut,
  Shield, Menu, X, Globe, Folder, Code2, ExternalLink, User, Plus, ChevronDown, Loader2, Scale, Bot
} from "lucide-react";
import { adminApiUrl } from "@/lib/adminApi";

const navItems = [
  { label: "Dashboard",   href: "/admin",           icon: LayoutDashboard, module: 'dashboard' },
  { label: "Pages",       href: "/admin/pages",      icon: FileText, module: 'pages', sub: [{label: "All Pages", href: "/admin/pages"}, {label: "Add New", href: "/admin/pages"}] },
  { label: "Blogs",       href: "/admin/blogs",      icon: FileText, module: 'blog', sub: [
    {label: "All Posts", href: "/admin/blogs"},
    {label: "Add New", href: "/admin/blogs/new"},
    {label: "Categories", href: "/admin/blogs/categories"},
    {label: "Tags", href: "/admin/blogs/tags"}
  ] },
  { label: "Portfolio",   href: "/admin/portfolio",  icon: Briefcase, module: 'blog', sub: [
    {label: "All Case Studies", href: "/admin/portfolio"},
    {label: "Add New", href: "/admin/portfolio/new"}
  ] },
  { label: "Media",       href: "/admin/media",      icon: ImageIcon, module: 'media', sub: [{label: "Library", href: "/admin/media"}, {label: "Add New", href: "/admin/media"}] },
  { label: "Reviews",     href: "/admin/reviews",    icon: Star, module: 'pages' }, 
  { label: "Projects",    href: "/admin/projects",   icon: Folder, module: 'pages' },
  { label: "FAQ",         href: "/admin/faq",        icon: CircleHelp, module: 'pages' },
  { label: "Legal Pages", href: "/admin/legal",      icon: Scale, module: 'pages' },
  { label: "Services",    href: "/admin/services",   icon: Briefcase, module: 'pages' },
  { label: "Submissions", href: "/admin/submissions", icon: Phone, module: 'submissions' },
  { label: "Users",       href: "/admin/users",       icon: User, module: 'users', sub: [{label: "All Users", href: "/admin/users"}, {label: "Add User", href: "/admin/users"}, {label: "Roles", href: "/admin/roles"}] },
  { label: "Activity Logs", href: "/admin/activity-logs",      icon: FileText, module: 'logs' },
  { label: "SEO Files",   href: "/admin/seo-files",  icon: Bot, module: 'seo', sub: [
    {label: "robots.txt", href: "/admin/seo-files?tab=robots"},
    {label: "llms.txt", href: "/admin/seo-files?tab=llms"}
  ] },
  { label: "Scripts",     href: "/admin/scripts",    icon: Code2, module: 'settings' },
  { label: "Settings",    href: "/admin/settings",   icon: Settings, module: 'settings' },
];

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [sessionError, setSessionError] = useState(false);
  const [sessionRetry, setSessionRetry] = useState(0);
  const [mobileOpen, setMobileOpen] = useState(false);
  const pathname = usePathname();
  const router = useRouter();

  const cleanPath = (pathname || "").replace(/\/+$/, "");
  const isPublicPath = cleanPath === "/admin/login" || cleanPath === "/admin/forgot-password" || cleanPath.startsWith("/admin/reset-password");

  // Admin pages and editor tabs used fade/slide transitions; with AnimatePresence mode="wait" each
  // tab click waited ~0.3s (exit, then enter) before the next tab appeared. Skip every animation
  // while the dashboard is mounted (set during render so first-mount animations are skipped too),
  // and restore it for the public site on the way out.
  if (typeof window !== "undefined") MotionGlobalConfig.skipAnimations = true;
  useEffect(() => () => { MotionGlobalConfig.skipAnimations = false; }, []);

  // The dashboard is theme-independent: the public site's `dark` class on <html> (set from the
  // visitor's localStorage preference) flips ~60 `.dark ...` rules and every shadcn CSS variable,
  // which used to leak the dark palette into admin inputs, tables and text. Keep <html> light for
  // as long as any admin route is mounted (a MutationObserver undoes anything that re-adds it),
  // then restore the visitor's preference when they navigate back to the site.
  useEffect(() => {
    const html = document.documentElement;
    const strip = () => {
      if (html.classList.contains("dark")) html.classList.remove("dark");
    };
    strip();
    html.style.colorScheme = "light";
    const observer = new MutationObserver(strip);
    observer.observe(html, { attributes: true, attributeFilter: ["class"] });
    return () => {
      observer.disconnect();
      html.style.colorScheme = "";
      try {
        const stored = localStorage.getItem("theme_preference");
        const prefersDark = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
        const isDark = stored === "dark" || (!stored && prefersDark);
        if (isDark) html.classList.add("dark");
      } catch {}
    };
  }, []);

  useEffect(() => {
    document.title = "Mohsin Designs Admin Dashboard";

    if (isPublicPath || cleanPath.startsWith("/admin/login")) {
      setLoading(false);
      return;
    }

    // If user session is already loaded in React state, avoid re-fetching on sub-route transitions
    if (user) {
      setLoading(false);
      return;
    }

    let isMounted = true;

    fetch(adminApiUrl("/api/admin/me"), { credentials: "include", cache: "no-store" })
      .then(async res => {
        if (res.status === 401) {
          if (isMounted && !cleanPath.startsWith("/admin/login")) {
            window.location.href = "/admin/login/?from=" + encodeURIComponent(pathname);
          }
          return null;
        }
        if (!res.ok) {
          throw new Error("Failed to load session");
        }
        return res.json();
      })
      .then(data => {
        if (!data || !isMounted) return;
        if (data.error) {
          if (!cleanPath.startsWith("/admin/login")) {
            window.location.href = "/admin/login/?from=" + encodeURIComponent(pathname);
          }
        } else {
          setSessionError(false);
          setUser(data);
        }
      })
      .catch((err) => {
        console.error("Session load error:", err);
        // No redirect here: a transient error must not bounce the admin into a login loop.
        if (isMounted && !user) setSessionError(true);
      })
      .finally(() => {
        if (isMounted) setLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, [pathname, isPublicPath, cleanPath, sessionRetry]);

  if (isPublicPath) return <>{children}</>;
  if (!loading && !user && sessionError && !cleanPath.startsWith("/admin/login")) {
    return (
      <div className="h-screen flex flex-col items-center justify-center gap-3 bg-[#f0f0f1] text-[#1d2327] text-[14px]">
        <p>Could not verify your session.</p>
        <button
          onClick={() => { setSessionError(false); setLoading(true); setSessionRetry((n) => n + 1); }}
          className="bg-[#2271b1] text-white px-4 py-1.5 rounded-[3px] hover:bg-[#135e96]"
        >
          Retry
        </button>
      </div>
    );
  }
  // The page mounts (hidden) while the session check is in flight, so its own data requests run in
  // parallel with /api/admin/me instead of after it. Children keep the same tree position in both
  // states so they are not remounted when the session resolves.
  const ready = !loading && !!user;

  const filteredNav = navItems.filter(item => {
    if (item.module === 'dashboard') return true;
    const perms = user?.permissions?.[item.module];
    return perms ? perms.read : true;
  });

  return (
    <div className="flex flex-col h-screen bg-[#f0f0f1] overflow-hidden antialiased">
      {!ready && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center bg-[#f0f0f1]">
          <Loader2 className="w-6 h-6 animate-spin text-[#2271b1]" />
        </div>
      )}
      {/* Top Bar */}
      {ready ? (
      <header className="flex items-center justify-between px-2 h-10 bg-[#1d2327] text-[#c3c4c7] text-[13px] z-[60] flex-shrink-0 shadow-[0_1px_0_rgba(255,255,255,0.05)] select-none">
         <div className="flex items-center h-full">
            <button onClick={() => setMobileOpen(!mobileOpen)} className="lg:hidden hover:bg-[#2c3338] px-3 h-full"><Menu className="w-4 h-4" /></button>
            <Link href="/admin" className="hover:bg-[#2c3338] px-4 h-full flex items-center gap-2">
               <Shield className="w-4.5 h-4.5 text-[#72aee6]" />
               <span className="font-bold text-[#f0f0f1]">Mohsin Designs</span>
            </Link>
            <Link href="/" target="_blank" className="hover:bg-[#2c3338] px-3.5 h-full flex items-center gap-1.5 hidden sm:flex">
               <Globe className="w-3.5 h-3.5 text-[#8f959c]" />
               <span className="font-medium text-[#c3c4c7] hover:text-white transition-colors">Visit Site</span>
            </Link>
         </div>
         <div className="flex items-center h-full">
            <div className="hover:bg-[#2c3338] px-4 h-full flex items-center gap-2 cursor-pointer group">
               <span className="text-[#c3c4c7] group-hover:text-[#72aee6] transition-colors">Howdy, {user.username}</span>
               <div className="w-6 h-6 bg-[#3c434a] rounded-sm flex items-center justify-center border border-[#50575e]">
                  <User className="w-4 h-4 text-[#a7aaad]" />
               </div>
            </div>
         </div>
      </header>
      ) : null}

      <div className="flex-1 flex overflow-hidden">
        {ready ? <Sidebar user={user} navItems={filteredNav} onClose={() => setMobileOpen(false)} isMobile={mobileOpen} /> : null}
        <main className="flex-1 overflow-y-auto p-4 sm:p-8 relative select-text" style={ready ? undefined : { visibility: "hidden" }}>
           <AnimatePresence mode="wait">
             <motion.div key={pathname} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.2 }}>
               {children}
             </motion.div>
           </AnimatePresence>
        </main>
      </div>
    </div>
  );
}

function Sidebar({ user, navItems, onClose, isMobile }: { user: any, navItems: any[], onClose: () => void, isMobile: boolean }) {
  const pathname = usePathname();
  const router = useRouter();

  const handleLogout = async () => {
    try {
      await fetch(adminApiUrl("/api/admin/logout"), { method: "POST" });
    } finally {
      window.location.href = "/admin/login/";
    }
  };

  const cleanPath = (pathname || "").replace(/\/+$/, "") || "/";

  return (
    <>
      <aside className={`
        fixed lg:relative h-full left-0 w-44 bg-[#1d2327] text-[#f0f0f1] border-r border-[#3c434a] z-[100] transition-transform duration-300
        ${isMobile ? "translate-x-0" : "-translate-x-full lg:translate-x-0"}
        overflow-visible
      `}>
        <nav className="flex-1 flex flex-col py-1 overflow-visible">
          <div className="flex-1 overflow-visible">
            {navItems.map((item) => {
              const itemPath = item.href.replace(/\/+$/, "") || "/";
              const active = cleanPath === itemPath || (itemPath !== "/admin" && cleanPath.startsWith(itemPath));
              const Icon = item.icon;
              return (
                <div key={item.href} className="relative group">
                  <Link
                    href={item.href}
                    onClick={onClose}
                    className={`flex items-center gap-2.5 py-2.5 text-[13px] transition-all ${
                      active
                        ? "bg-[#1c2226] border-l-[3px] border-[#72aee6] text-white hover:text-white font-bold pl-[13px] pr-3"
                        : "border-l-[3px] border-transparent hover:bg-[#2c3338] hover:text-[#72aee6] text-[#c3c4c7] pl-[13px] pr-3"
                    }`}
                  >
                    <Icon className={`w-4 h-4 shrink-0 transition-colors ${active ? "text-[#72aee6]" : "text-[#a7aaad] group-hover:text-[#72aee6]"}`} />
                    <span>{item.label}</span>
                  </Link>
                  {item.sub && (
                    <div className="absolute left-full top-0 w-44 bg-[#2c3338] border border-[#3c434a]/80 shadow-xl hidden group-hover:block z-[200]">
                       {item.sub.map((s: { label: string, href: string }) => (
                         <Link 
                           key={s.label} 
                           href={s.href} 
                           onClick={onClose} 
                           className="block px-4 py-2.5 text-[12px] text-[#c3c4c7] hover:bg-[#1c2226] hover:text-[#72aee6] border-b border-[#3c434a]/30 last:border-0 transition-colors"
                         >
                           {s.label}
                         </Link>
                       ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          <div className="p-2 border-t border-[#3c434a]">
             <button onClick={handleLogout} className="w-full flex items-center gap-2.5 px-3 py-2 text-[12px] text-[#c3c4c7] hover:text-[#d63638] transition-colors">
                <LogOut className="w-4 h-4" />
                <span>Logout</span>
             </button>
          </div>
        </nav>
      </aside>
      {isMobile && <div className="fixed inset-0 bg-black/50 z-[90] lg:hidden" onClick={onClose} />}
    </>
  );
}
