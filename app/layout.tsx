import "@fontsource-variable/inter";
import "./globals.css";
export const metadata = {
  title: "Vayra · Agent studio",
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
