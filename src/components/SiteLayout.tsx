"use client";

import dynamic from "next/dynamic";
// import ChatWidget from "./ChatWidget";
import { usePathname } from "next/navigation";

// Loaded on demand so admin routes (which never render the public shell) don't download the
// navbar, footer, framer-motion and the full icon set. Public pages still server-render them.
const Navbar = dynamic(() => import("./Navbar"));
const Footer = dynamic(() => import("./Footer"));
const PageTransition = dynamic(() => import("./PageTransition"));

export default function SiteLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const isAdmin = pathname?.startsWith("/admin");

  // If we are on an admin route, we completely bypass the standard SiteLayout wrapper (Navbar, Footer)
  if (isAdmin) {
    return <div className="relative min-h-screen bg-[#080808]">{children}</div>;
  }

  return (
    <div className="relative min-h-screen bg-background">
      <div className="relative min-h-screen">
        {/* 
          Keep the layout structure static and only animate children.
          This prevents the Navbar/Footer from flashing during transitions.
        */}
        <div className="relative z-10 flex flex-col min-h-screen opacity-100">
          <Navbar />
          
          <main className="flex-grow">
            <PageTransition>{children}</PageTransition>
          </main>
          
          <div>
            <Footer />
          </div>
        </div>
      </div>

      {/* AI Chatbot commented out per request */}
      {/* <ChatWidget /> */}
    </div>
  );
}