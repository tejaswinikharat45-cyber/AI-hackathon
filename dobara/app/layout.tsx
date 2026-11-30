import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import { Suspense } from "react";
import "./globals.css";
import { StoreProvider } from "@/lib/store";
import BottomNav from "@/components/BottomNav";
import SideNav from "@/components/SideNav";

const body = Plus_Jakarta_Sans({
  variable: "--font-body",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
});

export const metadata: Metadata = {
  title: "Dobara — Good Food. Again.",
  description: "Rescue fresh surplus meals from neighbourhood kitchens across Bengaluru at up to 55% off.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#fcf2e2",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${body.variable} h-full antialiased`}>
      <body className="min-h-full bg-background">
        <StoreProvider>
          {/* Phone: one column + bottom bar. Tablet: wider column + bottom bar. Desktop: sidebar + wide column. */}
          <div className="lg:flex">
            <Suspense fallback={<div className="hidden w-60 shrink-0 lg:block" />}>
              <SideNav />
            </Suspense>
            <div className="min-w-0 flex-1">
              <div className="app-col relative min-h-screen md:px-4 lg:px-6">{children}</div>
            </div>
          </div>
          <Suspense fallback={null}>
            <BottomNav />
          </Suspense>
        </StoreProvider>
      </body>
    </html>
  );
}
