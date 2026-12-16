/**
 * Root layout: wraps every page. Loads the fonts (next/font self-hosts them,
 * so there's no request to Google at runtime), the global CSS, and the inline
 * theme script that prevents a light/dark flash on load.
 */
import type { Metadata } from "next";
import { Inter, JetBrains_Mono, Source_Serif_4 } from "next/font/google";
import "./globals.css";
import { themeInitScript } from "@/lib/theme";

const sans = Inter({ variable: "--font-sans-ui", subsets: ["latin"] });
const serif = Source_Serif_4({ variable: "--font-serif-display", subsets: ["latin"] });
const mono = JetBrains_Mono({ variable: "--font-mono-ui", subsets: ["latin"] });

// Default metadata; individual pages (see app/page.tsx) can override it
export const metadata: Metadata = {
  title: "Robot Twin",
  description: "A browser-based digital twin of a 4-axis robot arm",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${sans.variable} ${serif.variable} ${mono.variable} h-full antialiased`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
