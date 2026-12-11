import type { Metadata } from "next";
import { Inter, JetBrains_Mono, Playfair_Display } from "next/font/google";
import Nav from "@/components/Nav";
import ParticleBackground from "@/components/ParticleBackground";
import "./globals.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  display: "swap",
});

const jetbrains = JetBrains_Mono({
  variable: "--font-jetbrains",
  subsets: ["latin"],
  display: "swap",
});

const playfair = Playfair_Display({
  variable: "--font-playfair",
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "Smart Lost & Found",
  description:
    "Lost something on campus? Post it here and reunite with the owner.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${inter.variable} ${jetbrains.variable} ${playfair.variable} h-full font-sans antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <ParticleBackground />
        <Nav />
        {children}
      </body>
    </html>
  );
}
