import type { Metadata, Viewport } from 'next'
import { Geist } from 'next/font/google'
import { Analytics } from '@vercel/analytics/react'
import { AppShell } from '@/components/app-shell'
import './globals.css'

const geist = Geist({ subsets: ['latin'], variable: '--font-geist' })
export const metadata: Metadata = {
  metadataBase: new URL('https://cenamoz-music.vercel.app'),
  title: 'CenaMoz Music · O som é nosso',
  description: 'Um espaço para descobrir e ouvir música original da nossa cena.',
  manifest: '/manifest.json',
  openGraph: {
    title: 'CenaMoz Music · O som é nosso',
    description: 'Descubra, ouça e sinta o som que é nosso: música original da nossa cena.',
    url: '/',
    siteName: 'CenaMoz Music',
    locale: 'pt_MZ',
    type: 'website',
    images: [{ url: 'https://pub-f5299c4647c84d11997071186d406b93.r2.dev/CenaMoz/CenaMoz.png' }],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'CenaMoz Music · O som é nosso',
    description: 'Descubra, ouça e sinta o som que é nosso: música original da nossa cena.',
    images: ['https://pub-f5299c4647c84d11997071186d406b93.r2.dev/CenaMoz/CenaMoz.png'],
  },
  icons: {
    icon: [
      { url: '/icon-dark-32x32.png', sizes: '32x32', type: 'image/png' },
      { url: '/favicon-48.png', sizes: '48x48', type: 'image/png' },
    ],
    apple: '/apple-icon.png',
  },
  appleWebApp: { capable: true, statusBarStyle: 'black-translucent', title: 'CenaMoz' },
}
export const viewport: Viewport = {
  themeColor: '#101b20',
  colorScheme: 'dark light',
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
}

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="pt" className="bg-background">
      <body className={`${geist.variable} font-sans antialiased`}>
        {/* Conexões antecipadas: catálogo (Supabase) e mídia (R2) respondem mais cedo. */}
        <link rel="preconnect" href="https://fnmnouctgshewwrjomit.supabase.co" crossOrigin="anonymous" />
        <link rel="dns-prefetch" href="https://pub-f5299c4647c84d11997071186d406b93.r2.dev" />
        <AppShell>{children}</AppShell>
        <Analytics />
      </body>
    </html>
  )
}
