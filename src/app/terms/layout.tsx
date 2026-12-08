import { Metadata } from "next";
import { getLegalPageMetadata } from "@/lib/legalPages";

// SEO comes from complete_data.termsPage.seo (Admin > Legal Pages > SEO).
export async function generateMetadata(): Promise<Metadata> {
  return getLegalPageMetadata("terms");
}

export default function TermsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
