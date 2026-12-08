import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import localFont from "next/font/local";
import Motion from "@/components/Motion";
import TopBar from "@/components/TopBar";
import Footer from "@/components/Footer";
import Offline from "@/components/Offline";
import Pulse from "@/components/Pulse";
import AuthProvider from "@/components/AuthProvider";
import ConferencesProvider from "@/components/ConferencesContext";
import { getSummaries } from "@/lib/data";
import { themeBootScript } from "@/lib/theme";

export const revalidate = 60;

import "./globals.css";
import "./motion.css";
import "./scoped-ui.css";

// Before the first paint: if this browser holds a login, say so, so the top bar doesn't flash "Log In" while it checks.
const authHint = `try{for(var i=0;i<localStorage.length;i++){if(/^sb-.+-auth-token$/.test(localStorage.key(i)||"")){document.documentElement.dataset.auth="in";break}}}catch(e){}`;
// Before the first paint: the committee console keeps the site bar away unless the chair brought it back, so the page
// doesn't open with the bar and then lose it. The console itself confirms this once it knows what it is showing.
const barHint = `try{var p=new URLSearchParams(location.search);if(location.pathname.replace(/\\/$/,"")==="/chambers"&&!p.has("tab")&&(p.get("c")||localStorage.getItem("collex:chamber"))){var d=document.documentElement.dataset;d.console="on";if(localStorage.getItem("collex:console-bar")!=="show")d.bar="off"}}catch(e){}`;
// Fonts are downloaded at build time and served from collex.au, so visitors never contact Google.
const sans = Inter({ subsets: ["latin"], weight: ["400", "500", "600"], variable: "--font-sans", display: "swap" });
// The heading font: Plus Jakarta Sans bold. It is still called "serif" through the styles, from when the headings were
// set in one. The files are kept here (not fetched by name) so the face can be scaled: Plus Jakarta runs about 40% wider
// than the serif every size on the site was chosen for, so it is drawn at 76% of the size asked for, which puts
// headings back at about the width and height they were designed at.
const serif = localFont({
  src: [
    { path: "../assets/fonts/PlusJakartaSans-Bold-latin.woff2", weight: "700", style: "normal" },
    { path: "../assets/fonts/PlusJakartaSans-BoldItalic-latin.woff2", weight: "700", style: "italic" },
  ],
  variable: "--font-serif", display: "swap", declarations: [{ prop: "size-adjust", value: "76%" }],
});

export const metadata: Metadata = {
  title: "Collex · Sydney Model UN Conferences and Calendar",
  description: "Every Model UN conference in Sydney on one calendar, with dates, committees and how to apply. Free tools to chair a committee or run a conference.",
  metadataBase: new URL("https://collex.au"),
  openGraph: { siteName: "Collex", locale: "en_AU", type: "website" },
  twitter: { card: "summary_large_image" },
};

// The colour of the phone's address bar, to match the page in each theme.
export const viewport: Viewport = {
  // The site always shows its light theme, so the address bar matches it whatever the device is set to.
  themeColor: "#213a73",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const list = await getSummaries();
  return (
    <html lang="en-AU" data-theme="light" className={`${sans.variable} ${serif.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeBootScript }} />
        <script dangerouslySetInnerHTML={{ __html: authHint }} />
        <script dangerouslySetInnerHTML={{ __html: barHint }} />
      </head>
      <body>
        <a href="#top" className="skip">Skip to content</a>
        <AuthProvider>
          <ConferencesProvider list={list}>
            <Motion />
            <Offline />
            <Pulse />
            <TopBar />
            {children}
            <Footer />
          </ConferencesProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
