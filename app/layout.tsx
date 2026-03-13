import type { Metadata } from 'next'
export const metadata: Metadata = {
  title: 'CryptoBet — Live Crypto Price Predictions',
  description: 'Predict live Bitcoin & crypto prices. Win virtual coins in 60-second rounds.',
  manifest: '/manifest.json',
  themeColor: '#f59e0b',
  appleWebApp: { capable: true, statusBarStyle: 'black-translucent', title: 'CryptoBet' },
  viewport: { width: 'device-width', initialScale: 1, maximumScale: 1, userScalable: false },
  openGraph: { title: 'CryptoBet 🚀', description: 'I just turned 1000 coins into 8500 predicting live crypto. Try to beat me.', type: 'website' }
}
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head><link rel="apple-touch-icon" href="/icon-192.png" /><meta name="mobile-web-app-capable" content="yes" /></head>
      <body style={{ margin: 0, padding: 0, background: '#06060f', fontFamily: '-apple-system,BlinkMacSystemFont,"Inter",sans-serif', WebkitTapHighlightColor: 'transparent', userSelect: 'none', overscrollBehavior: 'none' }}>
        {children}
        <script dangerouslySetInnerHTML={{ __html: `if('serviceWorker' in navigator){window.addEventListener('load',()=>navigator.serviceWorker.register('/sw.js'))}` }} />
      </body>
    </html>
  )
}
