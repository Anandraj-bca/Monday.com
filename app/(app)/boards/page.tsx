"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useWorkspaceStore } from "@/hooks/useWorkspaceStore";
import { LoadingWorkspaceSkeleton } from "@/components/common/States";
import { getBoardHref } from "@/lib/utils/slugs";

export default function BoardsIndexPage() {
  const { state } = useWorkspaceStore();
  const router = useRouter();

  useEffect(() => {
    if (!state) return;
    if (state.boards[0]) {
      router.replace(getBoardHref(state.boards[0], state.boards));
    } else {
      router.replace("/workspace");
    }
  }, [state, router]);

  return <LoadingWorkspaceSkeleton />;
}
