import Link from "next/link";
import { SignIn } from "@clerk/nextjs";
import SupertimeLogo from "@/app/components/SupertimeLogo";

export default function Page() {
  return (
    <div className="supertime-fullscreen-auth fixed inset-0 z-50 min-h-[100dvh] w-full overflow-y-auto bg-background text-foreground flex flex-col items-center justify-center px-5 py-10 transition-colors">
      <div className="w-full max-w-md flex flex-col items-center">
        <div className="mb-4 flex flex-col items-center gap-2.5">
          <SupertimeLogo size={54} variant="mark" href="/" />
          <span className="text-2xl font-bold tracking-tight text-foreground">supertime</span>
        </div>

        <SignIn
          signUpUrl="/sign-up"
          appearance={{
            variables: {
              colorBackground: "transparent",
            },
            elements: {
              rootBox: "!w-full",
              cardBox: "!w-full !max-w-none !shadow-none !border-0 !rounded-none !bg-transparent !overflow-visible",
              card: "!w-full !max-w-none !shadow-none !border-0 !rounded-none !bg-transparent !px-0 !py-2 !overflow-visible",
              main: "!overflow-visible",
              logoBox: "!hidden",
              headerTitle: "!text-2xl !font-bold !tracking-tight !text-foreground",
              headerSubtitle: "!text-sm !text-muted",
              formButtonPrimary: "!h-11 !w-full !flex !items-center !justify-center !text-center !shadow-none !border-0 !bg-foreground hover:!opacity-90 !text-background !font-semibold !rounded-xl [&>span]:!flex [&>span]:!items-center [&>span]:!justify-center [&>span]:!gap-0",
              buttonArrowIcon: "!hidden",
              socialButtons: "!flex !flex-col !gap-3 !pt-2 !overflow-visible",
              socialButtonsBlockButton: "!min-h-[48px] !h-auto !w-full !py-2.5 !px-4 !border !border-solid !border-zinc-300 dark:!border-zinc-700 !shadow-none !bg-surface !rounded-xl !font-medium hover:!bg-zinc-50 dark:hover:!bg-zinc-800 !overflow-visible",
              lastAuthenticationStrategyBadge: "!top-[-9px] !right-3 !z-10",
              formFieldInput: "!h-11 !border !border-solid !border-zinc-300 dark:!border-zinc-700 !shadow-none !bg-surface !rounded-xl !px-3.5",
              footer: "!bg-transparent",
            },
          }}
        />

        <p className="mt-4 text-xs text-muted">
          New to Supertime?{" "}
          <Link href="/sign-up?forceRedirectUrl=/setup" className="font-semibold text-foreground underline underline-offset-4 hover:opacity-80">
            Create an account
          </Link>
        </p>
      </div>
    </div>
  );
}
