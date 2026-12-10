import type { Metadata, Viewport } from 'next'
import { Geist } from 'next/font/google'
import { AppShell } from '@/components/app-shell'
import './globals.css'

const geist = Geist({ subsets: ['latin'], variable: '--font-geist' })
export const metadata: Metadata = { title: 'CenaMoz Music — O som é nosso', description: 'Um espaço para descobrir e ouvir música original da nossa cena.' }
export const viewport: Viewport = { themeColor: '#101b20', colorScheme: 'dark light' }

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="pt" className="bg-background"><body className={`${geist.variable} font-sans antialiased`}><AppShell>{children}</AppShell></body></html>
}
