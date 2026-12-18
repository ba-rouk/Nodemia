import "./globals.css";

export const metadata = {
  title: "Nodemia — Where people and ideas connect",
  description: "A new space to connect, create, and build together.",
  applicationName: "Nodemia",
  icons: { icon: "/icon.svg" },
};

export const viewport = {
  themeColor: "#080910",
  colorScheme: "dark",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
