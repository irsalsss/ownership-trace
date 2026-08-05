import type { Metadata } from 'next';
import { IBM_Plex_Mono, IBM_Plex_Sans } from 'next/font/google';
import Link from 'next/link';
import { QueryProvider } from '@/components/QueryProvider';
import './globals.css';

const plexSans = IBM_Plex_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-plex-sans',
});

const plexMono = IBM_Plex_Mono({
  subsets: ['latin'],
  weight: ['400', '500'],
  variable: '--font-plex-mono',
});

export const metadata: Metadata = {
  title: 'Ownership Trace',
  description:
    'Trace beneficial ownership through layered corporate structures.',
};

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html
      lang="en"
      className={`${plexSans.variable} ${plexMono.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col bg-background text-foreground">
        <header className="border-b border-border">
          <div className="mx-auto flex w-full max-w-5xl items-center justify-between gap-4 px-5 py-4">
            <Link href="/" className="font-medium tracking-tight">
              Ownership Trace
            </Link>
            <Link
              href="/compare"
              className="text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
            >
              Compare bidders
            </Link>
          </div>
        </header>

        <main className="flex-1">
          <QueryProvider>{children}</QueryProvider>
        </main>

        <footer className="border-t border-border">
          <div className="mx-auto w-full max-w-5xl px-5 py-6 text-sm text-muted-foreground">
            All ownership data shown here is synthetic and every company, person
            and shareholding is fictional. Nothing on this site describes a real
            entity or a real filing.
          </div>
        </footer>
      </body>
    </html>
  );
}
