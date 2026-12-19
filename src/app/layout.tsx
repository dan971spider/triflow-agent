import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "TriFlow Agent — AI 三巨頭跨模型工作流自主編排 Agent",
  description:
    "ChatGPT × Gemini × Claude 跨模型工作流自主編排系統：具備主動需求補問、Google Search 即時聯網檢索、獨立 Critic 品質自檢與自動重試、站內實戰執行沙盒與隨時中止閉環。",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-Hant-TW" className="dark">
      <body className="min-h-screen bg-[#09090B] text-zinc-100 selection:bg-indigo-500/30 selection:text-indigo-200">
        {children}
      </body>
    </html>
  );
}
