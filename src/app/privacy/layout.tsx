import { Metadata } from "next";
import { getLegalPageMetadata } from "@/lib/legalPages";

// SEO comes from complete_data.privacyPage.seo (Admin > Legal Pages > SEO).
export async function generateMetadata(): Promise<Metadata> {
  return getLegalPageMetadata("privacy");
}

export default function PrivacyLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
