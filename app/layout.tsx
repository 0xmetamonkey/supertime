import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import { GlobalCallProvider } from "./components/SuperCall/GlobalCallContext";
import "./globals.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

export const viewport: Viewport = {
  themeColor: '#ffffff',
  width: 'device-width',
  initialScale: 1,
}

export const metadata: Metadata = {
  metadataBase: new URL('https://supertime.wtf'),
  title: "Supertime — Monetize your existence, and make art.",
  description: "Free browser-based 1:1 random video chat (Free Supertalk) and paid 1:1 live creator calls with UPI & cards at supertime.wtf. Zero downloads, 30-second rounds with +time extensions.",
  keywords: [
    "Supertime",
    "supertime.wtf",
    "Free Supertalk",
    "Omegle alternative",
    "random 1 on 1 video chat",
    "paid 1-on-1 video calls",
    "30 second video chat",
    "monetize your time",
    "creator storefront",
    "Supertalks",
    "Topmate alternative",
  ],
  alternates: {
    canonical: 'https://supertime.wtf',
  },
  icons: {
    icon: [
      { url: '/favicon.ico' },
      { url: '/favicon.svg', type: 'image/svg+xml' },
    ],
    apple: '/apple-touch-icon.png',
  },
  openGraph: {
    title: "Supertime — Monetize your existence, and make art.",
    description: "A marketplace where anyone can monetize their existence, and make art.",
    images: [{ url: '/og-image.png', width: 1200, height: 630, alt: 'Supertime' }],
  },
  verification: {
    google: 'ZPKkisFhFaYoSi1Y-uk3Q-zVlsTa-3x_WgMfigwQsFY',
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'Supertime',
  },
  manifest: '/manifest.json',
  formatDetection: {
    telephone: false,
  },
};

import { Suspense } from "react";
import { ClerkProvider } from "@clerk/nextjs";
import { ThemeProvider } from "./components/ThemeProvider";
import { LanguageProvider } from "./components/LanguageContext";
import { WalletProvider } from "./components/WalletContext";
import GlobalChatListenerWrapper from "./components/GlobalChatListenerWrapper";
import ServiceWorkerRegistrar from "./components/ServiceWorkerRegistrar";
import BottomNav from "./components/BottomNav";
import AnalyticsTracker from "./components/AnalyticsTracker";
import PostHogProvider from "./components/PostHogProvider";
import DevElementInspector from "./components/DevElementInspector";
import ReferralCapture from "./components/ReferralCapture";

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <ClerkProvider
      dynamic
      afterSignOutUrl="/"
      signInFallbackRedirectUrl="/dashboard"
      signUpFallbackRedirectUrl="/dashboard"
      localization={{
        signIn: {
          start: {
            title: "Sign in to Supertime",
            subtitle: "Welcome back! Please sign in to continue.",
          },
        },
        signUp: {
          start: {
            title: "Create your Supertime account",
            subtitle: "Welcome! Please fill in the details to get started.",
          },
        },
      }}
      appearance={{
        options: {
          socialButtonsVariant: "blockButton",
          logoPlacement: "inside",
          shimmer: false,
        },
        variables: {
          colorPrimary: "#111111",
          colorPrimaryForeground: "white",
          colorBackground: "white",
          colorForeground: "#111111",
          colorInput: "white",
          colorInputForeground: "#111111",
          borderRadius: "8px",
        },
        elements: {
          formButtonPrimary: "!bg-foreground hover:!opacity-90 !text-background font-semibold transition-opacity !flex !items-center !justify-center !text-center [&>span]:!flex [&>span]:!items-center [&>span]:!justify-center [&>span]:!gap-0",
          buttonArrowIcon: "!hidden",
          card: "border border-border rounded-xl shadow-sm !overflow-visible !bg-surface !text-foreground",
          cardBox: "!overflow-visible",
          main: "!overflow-visible",
          headerTitle: "font-semibold text-xl !text-foreground",
          headerSubtitle: "text-sm !text-muted",
          socialButtons: "!flex !flex-col !gap-3 !pt-2 !overflow-visible",
          socialButtonsBlockButton: "!min-h-[48px] !h-auto !py-2.5 !px-4 !border !border-solid !border-border !shadow-none !rounded-xl !font-medium !bg-surface !text-foreground hover:!opacity-90 !overflow-visible transition-colors",
          socialButtonsBlockButtonText: "font-medium !text-foreground",
          lastAuthenticationStrategyBadge: "!top-[-9px] !right-3 !z-10",
          formFieldLabel: "font-medium text-sm !text-foreground",
          formFieldInput: "border border-border rounded-lg p-3 !bg-surface !text-foreground focus:ring-1 focus:ring-foreground",
          footerActionText: "!text-muted",
          footerActionLink: "font-medium !text-foreground hover:opacity-80",
          identityPreviewText: "font-medium !text-foreground",
          identityPreviewEditButton: "!text-foreground hover:opacity-80",
          identityPreviewEditButtonIcon: "!text-foreground",
          userButtonAvatarBox: "border border-border",
          userButtonTrigger: "focus:shadow-none",
          userButtonPopoverCard: "!bg-surface !text-foreground border border-border rounded-xl shadow-lg",
          userButtonPopoverMain: "!bg-surface !text-foreground",
          userButtonPopoverActions: "!bg-surface !border-t !border-border",
          userButtonPopoverActionButton: "!text-foreground hover:!bg-background",
          userButtonPopoverActionButtonText: "!text-foreground",
          userButtonPopoverActionButtonIcon: "!text-muted",
          userPreviewMainIdentifier: "!text-foreground font-semibold",
          userPreviewSecondaryIdentifier: "!text-muted",
          userButtonPopoverFooter: "!hidden",
          footer: "!bg-transparent",
          internal_footer: "hidden",
        }
      }}
    >
      <html lang="en" suppressHydrationWarning>
        <head>
          <link
            rel="preconnect"
            href={
              process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY?.startsWith('pk_live_')
                ? 'https://clerk.supertime.wtf'
                : 'https://central-minnow-38.clerk.accounts.dev'
            }
            crossOrigin="anonymous"
          />
          <link rel="preconnect" href="https://img.clerk.com" crossOrigin="anonymous" />
          <meta name="zoom-domain-verification" content="ZOOM_verify_16ae31b7f3954bf48e30084ba1a6977b" />
          <script
            type="application/ld+json"
            dangerouslySetInnerHTML={{
              __html: JSON.stringify({
                "@context": "https://schema.org",
                "@graph": [
                  {
                    "@type": "Organization",
                    "@id": "https://supertime.wtf/#organization",
                    "name": "Supertime",
                    "url": "https://supertime.wtf",
                    "logo": "https://supertime.wtf/icon-512.png",
                    "email": "support@supertime.wtf",
                    "description": "A platform where creators, artists, and freelancers monetize their time through 30-second live video calls, +time extensions, and paid 1:1 sessions."
                  },
                  {
                    "@type": "SoftwareApplication",
                    "name": "Supertime",
                    "url": "https://supertime.wtf",
                    "applicationCategory": "CommunicationApplication",
                    "operatingSystem": "Web, Android",
                    "offers": {
                      "@type": "Offer",
                      "price": "0",
                      "priceCurrency": "USD"
                    },
                    "description": "Direct browser 1-on-1 video calls capped at 30 seconds with +time extensions, personal booking links, digital products, and upfront payments."
                  },
                  {
                    "@type": "FAQPage",
                    "mainEntity": [
                      {
                        "@type": "Question",
                        "name": "What is Supertime (supertime.wtf)?",
                        "acceptedAnswer": {
                          "@type": "Answer",
                          "text": "Supertime is a video and storefront platform where creators, designers, and founders monetize their time via 30-second live calls with +time extensions and direct paid 1:1 bookings."
                        }
                      },
                      {
                        "@type": "Question",
                        "name": "How much does Supertime cost?",
                        "acceptedAnswer": {
                          "@type": "Answer",
                          "text": "Free Supertalk is free for spontaneous 1:1 matching, and claiming your supertime.wtf/username link is free. Supertime charges a flat 20% platform fee only when you earn from paid bookings or digital products (you keep 80%)."
                        }
                      }
                    ]
                  }
                ]
              }),
            }}
          />
          <script
            dangerouslySetInnerHTML={{
              __html: `
                try {
                  var root = document.documentElement;
                  if (localStorage.theme === 'parchment') {
                    root.classList.remove('dark', 'light');
                    root.classList.add('parchment');
                  } else if (localStorage.theme === 'dark' || (!('theme' in localStorage) && window.matchMedia('(prefers-color-scheme: dark)').matches)) {
                    root.classList.remove('parchment');
                    root.classList.add('dark');
                  } else {
                    root.classList.remove('dark', 'parchment');
                  }
                } catch (_) {}
              `,
            }}
          />
        </head>
        <body
          className={`${inter.variable} font-sans antialiased bg-background text-foreground transition-colors duration-200 pb-20 md:pb-0`}
        >
          <PostHogProvider>
            <ThemeProvider>
              <LanguageProvider>
                <WalletProvider>
                  <GlobalCallProvider>{children}</GlobalCallProvider>
                  <BottomNav />
                  <Suspense fallback={null}>
                    <GlobalChatListenerWrapper />
                  </Suspense>
                  <ServiceWorkerRegistrar />
                  <AnalyticsTracker />
                  <ReferralCapture />
                  {process.env.NODE_ENV === "development" && <DevElementInspector />}
                </WalletProvider>
              </LanguageProvider>
            </ThemeProvider>
          </PostHogProvider>
        </body>
      </html>
    </ClerkProvider>
  );
}
