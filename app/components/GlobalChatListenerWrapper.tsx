import { auth, currentUser } from "@clerk/nextjs/server";
import { resolveUsername } from "../actions";
import GlobalChatListener from "./GlobalChatListener";
import { PushNotificationManager } from "./PushNotificationManager";

export default async function GlobalChatListenerWrapper() {
  let authResult;
  try {
    authResult = await auth();
  } catch {
    return null;
  }
  const { userId, sessionClaims } = authResult;
  if (!userId) return null;

  let email = (sessionClaims as { email?: string } | null)?.email || '';
  if (!email) {
    try {
      const user = await currentUser();
      email = user?.emailAddresses?.[0]?.emailAddress || '';
    } catch { }
  }
  
  if (!email) return null;

  const resolvedUsername = email ? await resolveUsername(email) : null;
  const username = resolvedUsername || (email ? email.split('@')[0] : '');

  return (
    <>
      <PushNotificationManager userId={username} />
      <GlobalChatListener username={username} />
    </>
  );
}
