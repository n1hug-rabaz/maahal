import type { Metadata, Viewport } from "next";
import { Heebo, Suez_One } from "next/font/google";
import "./globals.css";
import ServiceWorkerRegistrar from "@/components/pwa/ServiceWorkerRegistrar";
import UpdateNotice from "@/components/pwa/UpdateNotice";
import { UserProvider } from "@/components/providers/UserProvider";
import { getServerUser } from "@/lib/serverUser";

const heebo = Heebo({ subsets: ["hebrew"], variable: "--font-heebo" });
const suez = Suez_One({ weight: "400", subsets: ["hebrew"], variable: "--font-suez" });

export const metadata: Metadata = {
  title: "מגמת הרבנות במא''ל",
  description: "פלטפורמת אימון וניהול כוחות",
  applicationName: "מגמת הרבנות במא''ל",
  manifest: '/manifest.webmanifest',
  // תצוגת הקישור כשמשתמשים משתפים את האפליקציה
  metadataBase: new URL('https://maalx.vercel.app'),
  openGraph: {
    title: "מגמת הרבנות במא''ל",
    description: 'ניהול אימונים, שיבוצים וחיילי המגמה',
    siteName: "מגמת הרבנות במא''ל",
    locale: 'he_IL',
    type: 'website',
    images: [{ url: '/og-image.png', width: 1200, height: 630 }],
  },
  twitter: {
    card: 'summary_large_image',
    title: "מגמת הרבנות במא''ל",
    description: 'ניהול אימונים, שיבוצים וחיילי המגמה',
    images: ['/og-image.png'],
  },
  icons: {
    icon: [
      { url: '/icons/favicon-32.png', sizes: '32x32', type: 'image/png' },
      { url: '/icons/favicon-16.png', sizes: '16x16', type: 'image/png' },
      { url: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
    ],
    // אייקון אייפון: רקע כחול מלא (אייפון מציג שקיפות כשחור).
    // הצהרה מינימלית בדיוק כפי שאפל מתעדת, והקבצים יושבים גם בשורש האתר
    // בשמות שאפל מחפשת כברירת מחדל (apple-touch-icon-180x180.png וכו'),
    // כדי שלא יהיה תלוי בפירוש של תג יחיד.
    apple: [{ url: '/apple-touch-icon.png' }],
  },
  appleWebApp: {
    capable: true,
    // שם האפליקציה במסך הבית של המובייל
    title: "מא''ל",
    statusBarStyle: 'black-translucent',
  },
};

export const viewport: Viewport = {
  themeColor: '#1E293B',
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const serverUser = getServerUser();

  return (
    <html lang="he" dir="rtl" className={`${heebo.variable} ${suez.variable}`}>
      <body className="font-sans antialiased bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100 transition-colors">
        <ServiceWorkerRegistrar />
        <UpdateNotice />
        <UserProvider value={serverUser}>
            {children}
        </UserProvider>
      </body>
    </html>
  );
}
