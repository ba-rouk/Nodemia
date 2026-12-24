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
  themeColor: "#FFFFFF",
  colorScheme: "light",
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
        })();`}} />
      </head>
      <body>{children}<div id="overlay-root" /></body>
    </html>
  );
}
