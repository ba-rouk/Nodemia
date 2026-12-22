import "./globals.css";
import "./social-experience.css";
import "./reference-experience.css";
import "./overlay-system.css";
import OverlayProvider from "./overlay-system";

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
      <body><OverlayProvider>{children}</OverlayProvider><div id="overlay-root" /></body>
    </html>
  );
}
