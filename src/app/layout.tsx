import type { Metadata } from "next";
import { Inter } from "next/font/google";
import localFont from "next/font/local";
import "./globals.css";
import { CurrencyProvider } from "@/components/CurrencyProvider";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
// Vercel Web Analytics is cookieless, so we run it un-gated (the consent gate
// hid essentially all real traffic). Keep custom event payloads free of
// personal data (no emails / order ids).
import SiteAnalytics from "@/components/SiteAnalytics";
import SourceCapture from "@/components/SourceCapture";
import { absoluteUrl, siteConfig } from "@/config/site";
import { AMAZON_MUSIC_URL, DEVTO_URL, SPOTIFY_URL, YOUTUBE_URL } from "@/lib/podcast";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

// The cover face. next/font/google only lists the merged "Big Shoulders" family,
// whose opsz=72 cut sets about 3% wider, so the Display cut is self-hosted
// (latin subset from Google Fonts, SIL OFL, license alongside).
const bigShoulders = localFont({
  src: "./fonts/BigShouldersDisplay-latin.woff2",
  variable: "--font-big-shoulders",
  weight: "100 900",
});

export const metadata: Metadata = {
  title: "DevOps Interview Ebooks & Incident Labs | Cloud Prep",
  description: "Prepare for senior DevOps, cloud, and SRE interviews with 250+ worked questions across five practical ebooks, browser-based incident labs, and study roadmaps.",
  keywords: "devops interview questions, cloud computing, aws certification, kubernetes tutorial, docker guide, terraform iac, cicd pipelines, devops ebooks, cloud architect, sre interview prep",
  authors: [{ name: "DevOpsInterview.Cloud" }],
  creator: "DevOpsInterview.Cloud",
  publisher: "DevOpsInterview.Cloud",
  metadataBase: new URL(siteConfig.url),
  alternates: {
    canonical: '/',
    types: {
      'application/rss+xml': '/feed.xml',
    },
  },
  openGraph: {
    type: 'website',
    locale: 'en_US',
    url: siteConfig.url,
    siteName: siteConfig.name,
    title: 'DevOps Interview Ebooks & Incident Labs | Cloud Prep',
    description: 'Prepare for senior DevOps, cloud, and SRE interviews with worked questions, practical ebooks, and browser-based incident labs.',
    images: [
      {
        url: '/og-image.jpg',
        width: 1200,
        height: 630,
        alt: 'DevOpsInterview.Cloud: the five DevOps Interview Mastery books',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    // Add site/creator only after the owner supplies a real X handle (15 characters max).
    title: 'DevOps Interview Ebooks & Incident Labs | Cloud Prep',
    description: 'Prepare for senior DevOps, cloud, and SRE interviews with worked questions, ebooks, and incident labs.',
    images: ['/og-image.jpg'],
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      'max-video-preview': -1,
      'max-image-preview': 'large',
      'max-snippet': -1,
    },
  },
  // Google Search Console (and Bing) site verification via the HTML-tag method.
  // Set GOOGLE_SITE_VERIFICATION (and optionally a Bing code) in Vercel env vars;
  // Next omits the tag automatically when the value is unset.
  verification: {
    google: process.env.GOOGLE_SITE_VERIFICATION,
    other: process.env.BING_SITE_VERIFICATION
      ? { 'msvalidate.01': process.env.BING_SITE_VERIFICATION }
      : {},
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const organizationData = {
    "@context": "https://schema.org",
    "@type": "Organization",
    "@id": `${siteConfig.url}/#organization`,
    name: siteConfig.name,
    url: siteConfig.url,
    logo: absoluteUrl("/logo.png"),
    email: siteConfig.email,
    description: "Publisher of senior-level DevOps, cloud, and SRE interview preparation resources.",
    sameAs: [YOUTUBE_URL, SPOTIFY_URL, AMAZON_MUSIC_URL, DEVTO_URL],
  };
  const websiteData = {
    "@context": "https://schema.org",
    "@type": "WebSite",
    "@id": `${siteConfig.url}/#website`,
    name: siteConfig.name,
    url: siteConfig.url,
    description: "DevOps, cloud, and SRE interview preparation ebooks and interactive incident labs.",
    publisher: { "@id": `${siteConfig.url}/#organization` },
    inLanguage: siteConfig.language,
  };

  return (
    <html lang="en" className={`${inter.variable} ${bigShoulders.variable}`}>
      <body className="flex min-h-dvh flex-col antialiased">
        <script
          id="structured-data-organization"
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(organizationData).replace(/</g, "\\u003c") }}
        />
        <script
          id="structured-data-website"
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(websiteData).replace(/</g, "\\u003c") }}
        />
        <CurrencyProvider>
          <SiteHeader />
          {children}
          <SiteFooter />
          <SiteAnalytics />
          <SourceCapture />
        </CurrencyProvider>
      </body>
    </html>
  );
}
