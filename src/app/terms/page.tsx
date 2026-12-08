import LegalPageView from "@/components/legal/LegalPageView";
import { getLegalPage } from "@/lib/legalPages";

export const revalidate = 60; // Cache for 1 minute, updated via revalidatePath when Admin > Legal Pages saves

// Content is edited in Admin > Legal Pages (complete_data.termsPage); defaults in src/lib/legalPageDefaults.ts.
export default async function TermsPage() {
  const page = await getLegalPage("terms");
  return <LegalPageView kind="terms" page={page} />;
}
