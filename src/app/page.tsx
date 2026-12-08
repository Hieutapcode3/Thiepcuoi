import Invitation from "@/components/Invitation";
import { SiteProvider } from "@/lib/site";
import { loadSite } from "@/lib/site-store";

export const dynamic = "force-dynamic";

export default async function Page() {
  return (
    <SiteProvider value={(await loadSite())!}>
      <Invitation />
    </SiteProvider>
  );
}
