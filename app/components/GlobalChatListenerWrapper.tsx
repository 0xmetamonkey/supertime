import { auth, currentUser } from "@clerk/nextjs/server";
import { resolveUsername } from "../actions";
import GlobalChatListener from "./GlobalChatListener";
import { PushNotificationManager } from "./PushNotificationManager";
import GlobalStudioRecorder from "../dashboard/GlobalStudioRecorder";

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

  let resolvedUsername: string | null = null;
  try {
    resolvedUsername = email ? await resolveUsername(email) : null;
  } catch {
    resolvedUsername = null;
  }
  const username = resolvedUsername || (email ? email.split('@')[0] : '');

  return (
    <>
      <PushNotificationManager userId={username} />
      <GlobalChatListener username={username} />
      <GlobalStudioRecorder username={username} />
    </>
  );
}
