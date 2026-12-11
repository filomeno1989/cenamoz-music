import type { Metadata, Viewport } from 'next'
import { Geist } from 'next/font/google'
import { AppShell } from '@/components/app-shell'
import './globals.css'

const geist = Geist({ subsets: ['latin'], variable: '--font-geist' })
export const metadata: Metadata = {
  title: 'CenaMoz Music — O som é nosso',
  description: 'Um espaço para descobrir e ouvir música original da nossa cena.',
  manifest: '/manifest.json',
  icons: {
    icon: [
      { url: '/icon.svg', type: 'image/svg+xml' },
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
  return <html lang="pt" className="bg-background"><body className={`${geist.variable} font-sans antialiased`}><AppShell>{children}</AppShell></body></html>
}
