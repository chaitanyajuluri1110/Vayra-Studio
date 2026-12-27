import "@fontsource-variable/inter";
import "./globals.css";
import "./v3.css";
import "./v4.css";
import "./v5.css";
export const metadata = {
  title: "Vayra V5 · Agent studio",
  description: "Teach and test a multilingual receptionist for your business.",
  icons: { icon: "/favicon.svg" },
};
export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
