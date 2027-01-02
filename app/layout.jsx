import "./globals.css";
import "./social-experience.css";
import "./reference-experience.css";
import { IBM_Plex_Mono, Inter } from "next/font/google";
import { headers } from "next/headers";
import { IconSprite } from "./icon-system";

const plexMonoFont = IBM_Plex_Mono({ subsets: ["latin"], weight: ["400", "500"], display: "swap", adjustFontFallback: true, variable: "--font-plex" });
const interFont = Inter({ subsets: ["latin"], weight: ["400", "500", "600", "700", "800"], display: "swap", adjustFontFallback: true, variable: "--font-inter" });

export const metadata = {
  title: "nodemia. — Social, programmed",
  description: "A social network where every profile can become a programmable storefront.",
  applicationName: "Nodemia",
  icons: { icon: "/icon.svg" },
};

export const viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  interactiveWidget: "resizes-content",
  colorScheme: "light dark",
};

export default async function RootLayout({ children }) {
  const requestHeaders = await headers();
  const nonce = requestHeaders.get("x-nonce") || undefined;
  const commitId = String(process.env.RENDER_GIT_COMMIT || process.env.SOURCE_VERSION || "local").slice(0, 7);

  return (
    <html lang="en" className={`${plexMonoFont.variable} ${interFont.variable}`}>
      <head>
        <meta name="theme-color" content="transparent" />
        <script nonce={nonce} dangerouslySetInnerHTML={{__html:`(function () {
          var root = document.documentElement;
          var desktop = false;
          try {
            var preference = window.localStorage.getItem("nodemia.shell");
            desktop = preference === "desktop" || (preference !== "mobile" && window.matchMedia("(hover: hover) and (pointer: fine)").matches);
            // A new desktop session starts collapsed; hover/focus state is temporary.
            root.dataset.sidebar = "rail";
          } catch (error) {
            desktop = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
            root.dataset.sidebar = "rail";
          }
          root.dataset.shell = desktop ? "desktop" : "mobile";
          try {
            var theme = window.localStorage.getItem("nodemia.theme") || window.localStorage.getItem("nodemia.appearance") || "system";
            var systemDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
            root.dataset.theme = theme === "dark" || (theme === "system" && systemDark) ? "dark" : "light";
          } catch (error) {
            root.dataset.theme = "light";
          }
          root.style.colorScheme = root.dataset.theme;
        })();`}} />
        <script nonce={nonce} dangerouslySetInnerHTML={{__html:`(function () {
          var key = "nodemia.chunk-recovery.v1";
          var triggered = false;
          function readState() {
            try { return window.sessionStorage.getItem(key) || ""; } catch (error) { return ""; }
          }
          function writeState(value) {
            try { window.sessionStorage.setItem(key, value); } catch (error) {}
          }
          function isChunkFailure(value) {
            return /ChunkLoadError|Loading (?:CSS )?chunk|Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module/i.test(String(value || ""));
          }
          function recover() {
            if (triggered || readState() === "reloaded") return;
            triggered = true;
            if (!navigator.onLine) {
              writeState("pending");
              return;
            }
            writeState("reloaded");
            window.location.reload();
          }
          if (readState() === "pending" && navigator.onLine) {
            writeState("reloaded");
            window.location.reload();
            return;
          }
          window.addEventListener("error", function (event) {
            if (isChunkFailure(event.message) || isChunkFailure(event.filename)) recover();
          });
          window.addEventListener("unhandledrejection", function (event) {
            var reason = event.reason;
            if (isChunkFailure(reason && reason.message ? reason.message : reason)) recover();
          });
          window.addEventListener("online", function () {
            if (readState() === "pending") {
              writeState("reloaded");
              window.location.reload();
            }
          });
          window.setTimeout(function () {
            if (readState() === "reloaded") {
              try { window.sessionStorage.removeItem(key); } catch (error) {}
            }
          }, 15000);
        })();`}} />
      </head>
      <body>
        <IconSprite />
        {children}
        <footer className="nd-build-footer" aria-label={"Build " + commitId}>build {commitId}</footer>
        <div id="overlay-root" />
      </body>
    </html>
  );
}
