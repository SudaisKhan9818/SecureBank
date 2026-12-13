import "./globals.css";
import AppFrame from "@/components/AppFrame";

export const metadata = { title: "SecurePay - Premium Banking", description: "Secure, Fast, Premium Banking" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-bg text-text-primary">
        <AppFrame>{children}</AppFrame>
      </body>
    </html>
  );
}
