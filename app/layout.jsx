import "./globals.css";
import "./social-experience.css";
import "./reference-experience.css";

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

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <head>
        <meta name="theme-color" content="transparent" />\n          <link rel="preconnect" href="https://fonts.googleapis.com" />
          <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
          <link href="https://fonts.googleapis.com/css2?family=Hanken+Grotesk:ital,wght@0,400;0,500;0,600;0,700;1,400&family=IBM+Plex+Mono:wght@400;500&family=Inter:wght@700&display=swap" rel="stylesheet" />
        <script dangerouslySetInnerHTML={{__html:`(function () {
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
      </head>
      <body>{children}<div id="overlay-root" /></body>
    </html>
  );
}
