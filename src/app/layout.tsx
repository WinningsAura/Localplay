import type { Metadata, Viewport } from "next";
import "./globals.css";
import VisitorCounter from "../components/VisitorCounter";
import { siteUrl } from "../lib/site";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: { default: "LocalPlay — Find activities near you", template: "%s — LocalPlay" },
  description: "Discover local sports, fitness, martial arts, classes and recreation for every age.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>
        <a className="skipLink" href="#main-content">Skip to main content</a>
        <div id="main-content" tabIndex={-1}>{children}</div>
        <VisitorCounter />
      </body>
    </html>
  );
}
