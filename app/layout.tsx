
import type { Metadata } from "next";
import type { ReactNode } from "react";

import "./globals.css";
import BurgerMenu from "./ui/BurgerMenu/BurgerMenu";
import AuthProvider from "./providers/AuthProvider";

export const metadata: Metadata = {
  title: "Электронная книга рецептов",
  description: "Учебный проект на Next.js",
};

type RootLayoutProps = Readonly<{
  children: ReactNode;
}>;

export default function RootLayout({
  children,
}: RootLayoutProps) {
  return (
    <html lang="ru">
      <body>
        <AuthProvider>
          <BurgerMenu />
          {children}
        </AuthProvider>
      </body>
    </html>
  );
}
