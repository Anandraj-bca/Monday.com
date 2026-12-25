import React, { Suspense } from "react";
import { WaveMorphAuthCard } from "@/components/auth/WaveMorphAuthCard";

const ERROR_COPY: Record<string, string> = {
  access_denied: "Your account is inactive, suspended, unverified, or not invited.",
  auth_callback_failed: "Email verification link is invalid or expired.",
};

async function LoginContent({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; mode?: string; token?: string }>;
}) {
  const params = await searchParams;
  const initialMode = params.mode === "invite" ? "accept_invite" : "login";
  const initialError = params.error
    ? ERROR_COPY[params.error] ?? "Authentication error. Please sign in again."
    : null;

  return (
    <WaveMorphAuthCard
      initialMode={initialMode}
      initialToken={params.token ?? ""}
      initialError={initialError}
    />
  );
}

export default function LoginPage(props: {
  searchParams: Promise<{ error?: string; mode?: string; token?: string }>;
}) {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#f4f6fa]" />}>
      <LoginContent searchParams={props.searchParams} />
    </Suspense>
  );
}
