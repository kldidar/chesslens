import type { ReactNode } from "react";

/**
 * The centred panel of the sign-in, sign-up and password-reset pages: one 440 px column inside the public shell,
 * which draws the mark and the language switch above it (SCREEN_MAP §3).
 */
export function AuthCard({ title, lead, children }: { title: string; lead: ReactNode; children: ReactNode }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center px-4 py-12 sm:py-16">
      <div className="panel w-full max-w-[440px] p-7 sm:p-8">
        <h1 className="text-page-title">{title}</h1>
        <p className="mt-2 text-body-ui text-muted">{lead}</p>
        {children}
      </div>
    </div>
  );
}
