import type { Metadata } from 'next';
import DownloadClient from './DownloadClient';

export const metadata: Metadata = {
  title: 'Download Supertime — Web, iOS, Android APK & Desktop',
  description:
    'Use Supertime in your browser or install it on iPhone (Safari PWA), Android (PWA or direct APK), and Desktop with zero friction.',
  alternates: {
    canonical: 'https://supertime.wtf/download',
  },
  openGraph: {
    title: 'Download Supertime — Web, iOS, Android & Desktop',
    description:
      'Step-by-step device options to run Supertime on iOS, Android, Desktop, or straight in any browser.',
  },
};

export default function DownloadPage() {
  const configuredApkUrl =
    process.env.NEXT_PUBLIC_ANDROID_APK_URL?.trim() ||
    'https://c5mwiz0qva0eicaw.public.blob.vercel-storage.com/releases/Supertime-v1.0.1.apk';
  const playStoreUrl = process.env.NEXT_PUBLIC_PLAY_STORE_URL?.trim() || '';

  return (
    <DownloadClient
      configuredApkUrl={configuredApkUrl}
      playStoreUrl={playStoreUrl}
    />
  );
}
