import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = {
  title: "ScamShield AI · Pause. Check. Stay protected.",
  description:
    "Explainable scam risk assessment, private reporting and practical digital safety training.",
};
export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body>{children}</body>
    </html>
  );
}
