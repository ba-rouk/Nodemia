import "./globals.css";

export const metadata = {
  title: "n. — Nodemia",
  description: "A new space to connect, create, and build together.",
  applicationName: "Nodemia",
  icons: { icon: "/icon.svg" },
};

export const viewport = {
  themeColor: "#F7FAF8",
  colorScheme: "light",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
