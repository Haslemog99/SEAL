import type { Metadata } from "next";

import "./globals.css";

export const metadata: Metadata = {
  title: "SEAL",
  description:
    "Point-in-time Solana token-risk evidence. CoinGecko calls are captured and hashed on the server.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
