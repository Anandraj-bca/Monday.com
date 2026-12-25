import React, { Suspense } from "react";
import { WaveMorphAuthCard } from "@/components/auth/WaveMorphAuthCard";

async function AcceptInviteContent({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const params = await searchParams;
  return (
    <WaveMorphAuthCard
      initialMode="accept_invite"
      initialToken={params.token ?? ""}
    />
  );
}

export default function AcceptInvitePage(props: {
  searchParams: Promise<{ token?: string }>;
}) {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#f4f6fa]" />}>
      <AcceptInviteContent searchParams={props.searchParams} />
    </Suspense>
  );
}
