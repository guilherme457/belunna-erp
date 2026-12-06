import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "BELUNNA — Gestão & PDV",
  description: "Sistema de gestão e frente de caixa da loja Belunna",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="pt-BR">
      <body className="antialiased bg-stone-50 text-stone-900">
        {children}
      </body>
    </html>
  );
}
