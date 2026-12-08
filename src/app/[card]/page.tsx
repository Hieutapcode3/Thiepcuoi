import { notFound } from "next/navigation";
import Invitation from "@/components/Invitation";
import { isCard } from "@/lib/card";
import { siteMetadata } from "@/lib/metadata";
import { SiteProvider } from "@/lib/site";
import { loadSite } from "@/lib/site-store";

export const dynamic = "force-dynamic";

type Props = { params: { card: string } };
const load = async (card: string) => (isCard(card) ? loadSite(card) : null);

export async function generateMetadata({ params }: Props) {
  const site = await load(params.card);
  return site ? siteMetadata(site) : {};
}

export default async function CardPage({ params }: Props) {
  const site = await load(params.card);
  if (!site) notFound();
  return (
    <SiteProvider value={site}>
      <Invitation />
    </SiteProvider>
  );
}
