import type { Metadata } from "next";
import type { ReactNode } from "react";
import { QueryProvider } from "@/providers/QueryProvider";
import "./globals.css";

export const metadata: Metadata = {
  title: "EPL Forecast Lab · KHDL Nhóm 5",
  description:
    "Hệ thống trực quan hóa và dự đoán kết quả – tỷ số Ngoại Hạng Anh bằng Poisson + Dixon-Coles, Logistic Regression và Link Analysis.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: ReactNode;
}>) {
  return (
    <html lang="vi" data-theme="dark">
      <body className="min-h-screen bg-canvas font-sans text-ink antialiased">
        <QueryProvider>{children}</QueryProvider>
      </body>
    </html>
  );
}
