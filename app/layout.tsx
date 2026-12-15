import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Doomsday Watch | Star Cineplex Ticket Tracker",
  description: "Monitor Star Cineplex for Avengers: Doomsday ticket availability.",
  applicationName: "Doomsday Watch",
  themeColor: "#070b09",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
