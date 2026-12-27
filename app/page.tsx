import { auth, currentUser } from "@clerk/nextjs/server";
import { resolveUsername } from "./actions";
import { getPlanStatus } from "./lib/quotas";
import LandingPageClient from "./LandingPageClient";

export const dynamic = 'force-dynamic';

export default async function LandingPage() {
  let userId: string | null = null;
  let sessionClaims: unknown = undefined;
  try {
    const authRes = await auth();
    userId = authRes.userId;
    sessionClaims = authRes.sessionClaims;
  } catch (e) {
    console.error("[Landing Page] auth() failed:", e);
  }
  let email = (sessionClaims as { email?: string } | undefined)?.email;

  // Fallback in case Clerk claim is lagging
  if (userId && !email) {
    try {
      const user = await currentUser();
      email = user?.emailAddresses?.[0]?.emailAddress;
    } catch (e) {
      console.error("[Landing Page] Clerk currentUser fallback failed:", e);
    }
  }

  let username: string | null = null;
  let initialIsPro = false;
  if (email) {
    try {
      const [resolvedUsername, planStatus] = await Promise.all([
        resolveUsername(email),
        getPlanStatus(email),
      ]);
      username = resolvedUsername;
      initialIsPro = planStatus.isPro;
    } catch {
      username = null;
      initialIsPro = false;
    }
  }

  return (
    <LandingPageClient
      session={userId ? { user: { id: userId, email: email } } : null}
      savedUsername={username}
      initialIsPro={initialIsPro}
    />
  );
}
