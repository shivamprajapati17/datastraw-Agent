import type { Metadata } from "next";
import "./globals.css";
import { NavBar } from "@/components/NavBar";

export const metadata: Metadata = {
  title: "Aura Skincare · Aria Voice Support",
  description: "Voice customer support agent console and call quality records for Aura Skincare.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen flex flex-col">
        <NavBar />
        <main className="flex-1 w-full max-w-[1360px] mx-auto px-4 sm:px-6 py-5">
          {children}
        </main>
      </body>
    </html>
  );
}
