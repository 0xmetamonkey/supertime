import type { Metadata } from 'next';
import Header from '../components/Header';
import Footer from '../components/Footer';
import EnterpriseClient from './EnterpriseClient';

export const metadata: Metadata = {
  title: 'Supertime Enterprise — Manage & Capture Live Team Conversations',
  description:
    'Browser-native 1:1 call rooms, two-party consent video & audio capture, collaborative TalkTime pads, and managed team seats for organizations on Supertime.',
  alternates: {
    canonical: 'https://supertime.wtf/enterprise',
  },
  openGraph: {
    title: 'Supertime Enterprise — Manage & Capture Live Conversations',
    description:
      'Give your team instant browser video rooms, watermark-free consent-gated recording, and centralized plan governance on supertime.wtf.',
    url: 'https://supertime.wtf/enterprise',
    type: 'website',
    images: [{ url: '/og-image.png', width: 1200, height: 630, alt: 'Supertime Enterprise' }],
  },
};

export default function EnterprisePage() {
  const structuredData = {
    '@context': 'https://schema.org',
    '@type': 'SoftwareApplication',
    name: 'Supertime Enterprise',
    applicationCategory: 'BusinessApplication',
    operatingSystem: 'Web Browser (Desktop & Mobile)',
    url: 'https://supertime.wtf/enterprise',
    description:
      'Enterprise conversation management and consent-gated browser video/audio capture platform on Supertime.',
    publisher: {
      '@type': 'Organization',
      name: 'Supertime',
      url: 'https://supertime.wtf',
    },
  };

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground font-sans antialiased transition-colors duration-300">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }}
      />
      <Header />
      <EnterpriseClient />
      <Footer />
    </div>
  );
}
