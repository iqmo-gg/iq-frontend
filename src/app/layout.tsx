import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: { default: 'IQ mo.gg', template: '%s - iqmo.gg' },
  description: 'Quick brain games against the clock.',
};

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="en">
      <body>
        <div className="app">{children}</div>
        {/* Version 1 is desktop only. The stylesheet swaps the app for this note on small screens. */}
        <p className="phone-note">
          iqmo.gg needs a bigger screen. Play this on a computer for now.
        </p>
      </body>
    </html>
  );
}
