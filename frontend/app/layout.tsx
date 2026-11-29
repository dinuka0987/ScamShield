import type { Metadata } from "next";
import localFont from "next/font/local";
import "./globals.css";
import "./guardify.css";
const manrope = localFont({
  src: "../public/fonts/manrope.ttf",
  variable: "--font-guardify",
  display: "swap",
  weight: "400 800",
});
export const metadata: Metadata = {
  title: "GUARDIFY · Your digital second opinion",
  description:
    "Explainable scam risk assessment, private reporting and practical digital safety training.",
};
export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={manrope.variable} suppressHydrationWarning>
      <body>{children}</body>
    </html>
  );
}
