import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { isDeviceCopyEnabled } from "@/lib/device-copy";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Daybook",
  description: "Personal task manager.",
  // Installing goes together with opening offline, and the new icon with both.
  ...(isDeviceCopyEnabled()
    ? { manifest: "/manifest.webmanifest", icons: { icon: { url: "/icons/icon-32.png", type: "image/png", sizes: "32x32" }, apple: "/icons/apple-touch-icon.png" } }
    : { icons: { icon: "/favicon.ico" } }),
};

/** `surface-card`, the colour of the bar at the top. */
export const viewport: Viewport = isDeviceCopyEnabled()
  ? {
      themeColor: [
        { media: "(prefers-color-scheme: light)", color: "#ffffff" },
        { media: "(prefers-color-scheme: dark)", color: "#18181b" },
      ],
    }
  : {};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
