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
  themeColor: "#000000",
  colorScheme: "light dark",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <head>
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
            var preference = window.localStorage.getItem("nodemia.theme") || (window.localStorage.getItem("nodemia.appearance") === "dark" ? "dark" : "system");
            var systemDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
            root.dataset.themePreference = preference;
            root.dataset.theme = preference === "dark" || (preference === "system" && systemDark) ? "dark" : "light";
          } catch (error) {
            root.dataset.themePreference = "system";
            root.dataset.theme = window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
          }
          root.style.colorScheme = root.dataset.theme;
        })();`}} />
      </head>
      <body>{children}<div id="overlay-root" /></body>
    </html>
  );
}
