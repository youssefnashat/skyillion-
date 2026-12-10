import type { Metadata, Viewport } from "next";
import { Jersey_10, Rubik } from "next/font/google";
import "./globals.css";

// Pixel display face for titles and the prompt, a rounded sans for everything you read at small sizes.
// Both are Google Fonts under the SIL Open Font License.
const display = Jersey_10({ variable: "--font-display", subsets: ["latin"], weight: "400" });
const body = Rubik({ variable: "--font-body", subsets: ["latin"], weight: ["400", "500", "700"] });

export const metadata: Metadata = {
  title: "Skyillion",
  description: "A daily Hypixel SkyBlock trivia dig. Rarer answers dig deeper.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#7ec8f2",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${display.variable} ${body.variable}`}>
      <body>
        {children}
        <footer className="footer">Skyillion is a fan project. Not affiliated with Hypixel, Mojang or Microsoft.</footer>
      </body>
    </html>
  );
}
