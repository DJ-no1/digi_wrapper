import type { Metadata } from "next";
import { Geist_Mono, Inter } from "next/font/google";
import { SiteHeader } from "@/components/site-header";
import "./globals.css";

const fontSans = Inter({
  variable: "--font-sans",
  subsets: ["latin"],
  display: "swap",
});

const fontMono = Geist_Mono({
  variable: "--font-mono",
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "Digi Wrapper — 1h droplet access",
  description:
    "Create an account, get one droplet for one hour, and open a browser terminal to run your workloads.",
  openGraph: {
    title: "Digi Wrapper",
    description: "One hour. One droplet. Browser terminal. Inference and SSH when you are ready.",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`dark ${fontSans.variable} ${fontMono.variable} h-full antialiased`}
    >
      <body className="flex min-h-screen flex-col font-sans">
        <SiteHeader />
        <div className="flex flex-1 flex-col">{children}</div>
      </body>
    </html>
  );
}
