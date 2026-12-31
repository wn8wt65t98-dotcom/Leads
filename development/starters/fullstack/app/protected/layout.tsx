import Link from "next/link";
import { Suspense } from "react";
import { AuthButton } from "@/components/auth-button";
export default function Layout({ children }: { children: React.ReactNode }) {
  return <div className="min-h-screen"><header className="border-b"><div className="mx-auto max-w-5xl px-5 h-16 flex items-center justify-between"><Link href="/" className="font-semibold">Моё приложение</Link><Suspense><AuthButton /></Suspense></div></header><main className="mx-auto max-w-5xl p-5 py-10">{children}</main></div>;
}
