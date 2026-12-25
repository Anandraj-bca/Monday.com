import type { Metadata } from "next";
import { ToastProvider } from "@/hooks/useToast";
import "./globals.css";

export const metadata: Metadata = {
  title: "VIMI WORKSPACE — Plan. Manage. Deliver.",
  description:
    "Internal work management platform for Vimi Magic — boards, Kanban, reporting, team operations, and workflows.",
  icons: {
    icon: "/brand/vimimagic-mark.png",
    shortcut: "/brand/vimimagic-mark.png",
    apple: "/brand/vimimagic-mark.png",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="h-full bg-[#eceff8] text-[#323338]">
        <ToastProvider>{children}</ToastProvider>
      </body>
    </html>
  );
}
