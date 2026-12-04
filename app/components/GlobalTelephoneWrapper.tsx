import { auth, currentUser } from '@clerk/nextjs/server';
import { resolveUsername } from '../actions';
import { TelephoneProvider } from './TelephoneContext';

export default async function GlobalTelephoneWrapper({
  children,
}: {
  children: React.ReactNode;
}) {
  let authResult;
  try {
    authResult = await auth();
  } catch {
    return <>{children}</>;
  }

  const { userId, sessionClaims } = authResult;
  if (!userId) return <>{children}</>;

  let email = (sessionClaims as { email?: string })?.email || '';
  let displayName = '';
  if (!email) {
    try {
      const user = await currentUser();
      email = user?.emailAddresses?.[0]?.emailAddress || '';
      displayName = user?.fullName || user?.firstName || '';
    } catch {}
  }

  if (!email) return <>{children}</>;

  const resolvedUsername = await resolveUsername(email);
  const username = resolvedUsername || email.split('@')[0] || '';

  if (!username) return <>{children}</>;

  return (
    <TelephoneProvider username={username} userId={userId} displayName={displayName}>
      {children}
    </TelephoneProvider>
  );
}
