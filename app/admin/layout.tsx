import Link from "next/link";
import { currentUser } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import { ADMIN_EMAILS } from "../config";
import DevMusicPlayer from "../components/DevMusicPlayer";

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await currentUser();

  if (!user) {
    console.log("[Admin] No signed-in user - Redirecting to /sign-in");
    redirect("/sign-in?redirect_url=/admin");
  }

  const emails = (user.emailAddresses || [])
    .map((e) => e.emailAddress?.toLowerCase().trim())
    .filter(Boolean);

  const authorizedEmail = emails.find((e) => ADMIN_EMAILS.includes(e));

  if (!authorizedEmail) {
    console.log(`[Admin] Unauthorized access attempt by ${emails.join(", ") || "unknown"}`);
    return (
      <div className="min-h-screen bg-background text-foreground flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-surface border border-border rounded-2xl p-6 text-center space-y-4 shadow-sm">
          <h1 className="text-xl font-bold">Admin Access Restricted</h1>
          <p className="text-sm text-muted">
            Signed in as <span className="font-mono text-foreground">{emails[0] || "unknown"}</span>, which is not in{" "}
            <code className="font-mono">ADMIN_EMAILS</code>.
          </p>
          <div className="flex justify-center gap-3 pt-2">
            <Link
              href="/"
              className="px-4 py-2 rounded-xl bg-foreground text-background text-xs font-semibold hover:opacity-90"
            >
              Go Home
            </Link>
            <Link
              href="/sign-in?redirect_url=/admin"
              className="px-4 py-2 rounded-xl border border-border text-xs font-semibold hover:bg-background"
            >
              Switch Account
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <>
      <DevMusicPlayer />
      {children}
    </>
  );
}
