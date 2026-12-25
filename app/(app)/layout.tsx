import React, { Suspense } from "react";
import { WorkspaceProvider } from "@/hooks/useWorkspaceStore";
import { AppShell } from "@/components/layout/AppShell";
import { LoadingWorkspaceSkeleton } from "@/components/common/States";

export default function ProtectedAppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <Suspense fallback={<LoadingWorkspaceSkeleton />}>
      <WorkspaceProvider>
        <AppShell>{children}</AppShell>
      </WorkspaceProvider>
    </Suspense>
  );
}
