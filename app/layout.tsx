import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "생체신호 길잡이",
  description:
    "측정하려는 생체신호가 민감정보에 해당할 수 있는지, IRB 심의가 필요해 보이는지 1차로 확인하는 도구",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ko" className="h-full antialiased">
      <body className="h-full">{children}</body>
    </html>
  );
}
