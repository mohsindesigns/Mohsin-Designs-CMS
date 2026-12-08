import LegalPageView from "@/components/legal/LegalPageView";
import { getLegalPage } from "@/lib/legalPages";

export const revalidate = 60; // Cache for 1 minute, updated via revalidatePath when Admin > Legal Pages saves

// Content is edited in Admin > Legal Pages (complete_data.privacyPage); defaults in src/lib/legalPageDefaults.ts.
export default async function PrivacyPolicyPage() {
  const page = await getLegalPage("privacy");
  return <LegalPageView kind="privacy" page={page} />;
}
