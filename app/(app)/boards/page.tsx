"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useWorkspaceStore } from "@/hooks/useWorkspaceStore";
import { LoadingWorkspaceSkeleton } from "@/components/common/States";

export default function BoardsIndexPage() {
  const { state } = useWorkspaceStore();
  const router = useRouter();

  useEffect(() => {
    if (!state) return;
    if (state.boards[0]) {
      router.replace(`/boards/${state.boards[0].id}`);
    } else {
      router.replace("/workspace");
    }
  }, [state, router]);

  return <LoadingWorkspaceSkeleton />;
}
