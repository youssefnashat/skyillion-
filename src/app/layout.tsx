import type { Metadata, Viewport } from "next";
import { Pixelify_Sans, VT323 } from "next/font/google";
import "./mc-gui.css";
import "./globals.css";

// Pixelify Sans for titles and buttons; VT323 for in-game text (chat, scoreboard, tooltips, action bar).
// Both are Google Fonts under the SIL Open Font License.
const display = Pixelify_Sans({ variable: "--font-display", subsets: ["latin"], weight: ["400", "600", "700"] });
const game = VT323({ variable: "--font-game", subsets: ["latin"], weight: "400" });

export const metadata: Metadata = {
  title: "Skyillion",
  description: "A daily Hypixel SkyBlock trivia dig. Rarer answers dig deeper.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#8CC4F2",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${display.variable} ${game.variable}`}>
      <body>{children}</body>
    </html>
  );
}
