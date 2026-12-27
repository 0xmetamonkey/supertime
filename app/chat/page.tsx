import { redirect } from "next/navigation";

export default async function ChatPage({
  searchParams,
}: {
  searchParams: Promise<{ to?: string; source?: string }>;
}) {
  const sp = await searchParams;
  const recipient = sp.to;
  const sourceParam = sp.source ? `&source=${encodeURIComponent(sp.source)}` : '';
  if (recipient) {
    redirect(`/dashboard?tab=inbox&to=${encodeURIComponent(recipient)}${sourceParam}`);
  } else {
    redirect(`/dashboard?tab=inbox`);
  }
}
