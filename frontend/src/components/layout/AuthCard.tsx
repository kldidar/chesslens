import type { ReactNode } from "react";
import { Logo } from "./Logo";

/** The centred card shared by the sign-in, sign-up and password-reset pages. */
export function AuthCard({ title, lead, children }: { title: string; lead: ReactNode; children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center px-4 py-12">
      <Logo className="mb-8" />
      <div className="card w-full max-w-md p-7 sm:p-8">
        <h1 className="font-display text-3xl">{title}</h1>
        <p className="mt-2 text-sm text-fog-400">{lead}</p>
        {children}
      </div>
    </div>
  );
}
