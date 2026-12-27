import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';

import { BRAND } from '@/lib/brand';
import { DeviceRoot } from '@/lib/client/DeviceRoot';

import { Typeface } from './Typeface';
import './globals.css';
import './device.css';

export const metadata: Metadata = {
  title: BRAND.name,
  description: BRAND.description,
  applicationName: BRAND.name,
  icons: { icon: '/icons/icon-192.png', apple: '/icons/apple-touch-icon.png' },
  appleWebApp: { capable: true, title: BRAND.name, statusBarStyle: 'black-translucent' },
  // Next only writes the standard name of this switch. Safari still wants its own before it minds the status bar style.
  other: { 'apple-mobile-web-app-capable': 'yes' },
  // Safari would turn the times and numbers of a case into links, which also breaks hydration.
  formatDetection: { telephone: false, date: false, address: false, email: false },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  interactiveWidget: 'resizes-visual',
  colorScheme: 'dark',
  themeColor: BRAND.background,
};

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="zh-CN">
      <body className="antialiased">
        <Typeface of="interface" />
        <DeviceRoot />
        {children}
      </body>
    </html>
  );
}
