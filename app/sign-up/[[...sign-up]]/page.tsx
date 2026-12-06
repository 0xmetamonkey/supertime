import { SignUp } from "@clerk/nextjs";
import SupertimeLogo from "@/app/components/SupertimeLogo";

export default function Page() {
  return (
    <div className="fixed inset-0 z-50 min-h-[100dvh] w-full overflow-y-auto bg-background text-foreground flex flex-col items-center justify-center px-5 py-10 transition-colors">
      <div className="w-full max-w-md flex flex-col items-center">
        <div className="mb-4 flex flex-col items-center gap-2.5">
          <SupertimeLogo size={54} variant="mark" href="/" />
          <span className="text-2xl font-bold tracking-tight text-foreground">supertime</span>
        </div>

        <SignUp
          appearance={{
            variables: {
              colorBackground: "transparent",
            },
            elements: {
              rootBox: "!w-full",
              cardBox: "!w-full !max-w-none !shadow-none !border-0 !rounded-none !bg-transparent",
              card: "!w-full !max-w-none !shadow-none !border-0 !rounded-none !bg-transparent !px-0 !py-2",
              headerTitle: "!text-2xl !font-bold !tracking-tight !text-foreground",
              headerSubtitle: "!text-sm !text-muted",
              formButtonPrimary: "!h-11 !bg-foreground hover:!opacity-90 !text-background !font-semibold !rounded-xl",
              socialButtonsBlockButton: "!h-11 !border !border-border !rounded-xl !font-medium hover:!bg-surface",
              formFieldInput: "!h-11 !border !border-border !rounded-xl !px-3.5",
              footer: "!bg-transparent",
            },
          }}
        />
      </div>
    </div>
  );
}
