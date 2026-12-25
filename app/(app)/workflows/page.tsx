"use client";

import React, { useState } from "react";
import { Plus, Workflow, Zap } from "lucide-react";
import { useWorkspaceStore } from "@/hooks/useWorkspaceStore";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import type { BoardAutomation, TaskStatus } from "@/types/domain";

const RULE_TEMPLATES: Array<{
  name: string;
  triggerType: BoardAutomation["triggerType"];
  triggerStatus?: TaskStatus;
  actionType: BoardAutomation["actionType"];
  targetGroupTitle?: string;
  description: string;
}> = [
  {
    name: "When status changes to Done, move to Completed",
    triggerType: "status_changed",
    triggerStatus: "done",
    actionType: "move_to_group",
    targetGroupTitle: "Completed",
    description: "Automatically organizes finished work into the Completed group.",
  },
  {
    name: "When status changes to Stuck, notify owner",
    triggerType: "status_changed",
    triggerStatus: "stuck",
    actionType: "notify_owner",
    description: "Alerts the task owner immediately when work becomes blocked.",
  },
  {
    name: "When task is created, set high priority",
    triggerType: "task_created",
    actionType: "set_priority",
    description: "Elevates newly captured urgent intake tasks automatically.",
  },
];

export default function WorkflowsPage() {
  const { state, currentUser, toggleAutomation, createAutomation } =
    useWorkspaceStore();
  const [modalOpen, setModalOpen] = useState(false);
  const [boardId, setBoardId] = useState("");
  const [name, setName] = useState("");
  const [triggerType, setTriggerType] =
    useState<BoardAutomation["triggerType"]>("status_changed");
  const [triggerStatus, setTriggerStatus] = useState<TaskStatus>("done");
  const [actionType, setActionType] =
    useState<BoardAutomation["actionType"]>("move_to_group");
  const [targetGroupTitle, setTargetGroupTitle] = useState("Completed");
  const [creating, setCreating] = useState(false);

  if (!state) return null;

  const isAdmin =
    currentUser?.role === "admin" || currentUser?.role === "super_admin";
  const defaultBoardId = boardId || state.boards[0]?.id || "";
  const automations = state.automations ?? [];

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!defaultBoardId || !name.trim()) return;
    setCreating(true);
    try {
      await createAutomation({
        boardId: defaultBoardId,
        name: name.trim(),
        triggerType,
        triggerStatus: triggerType === "status_changed" ? triggerStatus : undefined,
        actionType,
        targetGroupTitle:
          actionType === "move_to_group" ? targetGroupTitle : undefined,
      });
      setName("");
      setModalOpen(false);
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="flex-1 overflow-y-auto bg-[#fafbfc] p-5 sm:p-7 pb-20 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-[#d0d4e4] bg-white px-5 py-4">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-[#eef5ff] flex items-center justify-center text-[#0073ea]">
            <Workflow className="h-5 w-5" />
          </div>
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-wider text-[#0073ea]">
              Vimi Magic · Automations
            </div>
            <h1 className="text-xl font-semibold text-[#323338]">
              Workflows & Board Automations
            </h1>
            <p className="text-xs text-[#676879]">
              Create and manage rule recipes across your Vimi Workspace boards.
            </p>
          </div>
        </div>
        {isAdmin && (
          <Button variant="primary" onClick={() => setModalOpen(true)}>
            <Plus className="h-3.5 w-3.5" />
            New Workflow Rule
          </Button>
        )}
      </div>

      {/* Active Rules List */}
      <div className="rounded-[10px] border border-[#d0d4e4] bg-white overflow-hidden">
        <div className="flex items-center justify-between border-b border-[#e6e9ef] bg-[#f8f9fc] px-5 py-3">
          <span className="text-sm font-semibold text-[#323338]">
            Configured Rules ({automations.length})
          </span>
          <span className="text-[11px] text-[#676879]">
            {automations.filter((a) => a.isEnabled).length} active
          </span>
        </div>

        {automations.length === 0 ? (
          <div className="p-8 text-center space-y-2">
            <Zap className="h-7 w-7 text-[#0073ea] mx-auto" />
            <div className="text-sm font-semibold text-[#323338]">
              No automation rules configured yet
            </div>
            <p className="text-xs text-[#676879]">
              Use one of the quick-start templates below to add your first live workflow.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[#e6e9ef]">
            {automations.map((auto) => (
              <div
                key={auto.id}
                className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-3"
              >
                <div>
                  <div className="text-sm font-semibold text-[#323338]">
                    {auto.name}
                  </div>
                  <div className="text-xs text-[#676879]">
                    Board:{" "}
                    {state.boards.find((b) => b.id === auto.boardId)?.name ??
                      "Board"}{" "}
                    · Trigger: {auto.triggerType.replace("_", " ")} → Action:{" "}
                    {auto.actionType.replace("_", " ")}
                  </div>
                </div>
                <button
                  type="button"
                  disabled={!isAdmin}
                  onClick={() => void toggleAutomation(auto.id, !auto.isEnabled)}
                  className={`rounded-full px-3 py-1 text-xs font-semibold cursor-pointer disabled:opacity-60 ${
                    auto.isEnabled
                      ? "bg-[#00c875]/15 text-[#037f4c]"
                      : "bg-[#f5f6f8] text-[#676879]"
                  }`}
                >
                  {auto.isEnabled ? "Active" : "Paused"}
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Ready-to-Use Templates */}
      {isAdmin && state.boards.length > 0 && (
        <div className="space-y-3">
          <h2 className="text-sm font-semibold text-[#323338]">
            Quick-Add Workflow Templates
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {RULE_TEMPLATES.map((tpl) => (
              <div
                key={tpl.name}
                className="rounded-[10px] border border-[#d0d4e4] bg-white p-4 flex flex-col justify-between gap-3"
              >
                <div className="space-y-1">
                  <div className="text-xs font-semibold text-[#323338]">
                    {tpl.name}
                  </div>
                  <p className="text-[11.5px] text-[#676879]">{tpl.description}</p>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    void createAutomation({
                      boardId: state.boards[0].id,
                      name: tpl.name,
                      triggerType: tpl.triggerType,
                      triggerStatus: tpl.triggerStatus,
                      actionType: tpl.actionType,
                      targetGroupTitle: tpl.targetGroupTitle,
                    })
                  }
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add to {state.boards[0].name}
                </Button>
              </div>
            ))}
          </div>
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Create Workflow Rule"
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleCreate} className="space-y-3.5">
          <div>
            <label className="block text-xs font-medium text-[#323338] mb-1">
              Rule Name
            </label>
            <Input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Move Done tasks to Completed"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#323338] mb-1">
              Target Board
            </label>
            <select
              value={defaultBoardId}
              onChange={(e) => setBoardId(e.target.value)}
              className="h-8 w-full rounded-[4px] border border-[#c3c6d4] bg-white px-2 text-xs"
            >
              {state.boards.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#323338] mb-1">
                Trigger
              </label>
              <select
                value={triggerType}
                onChange={(e) =>
                  setTriggerType(e.target.value as BoardAutomation["triggerType"])
                }
                className="h-8 w-full rounded-[4px] border border-[#c3c6d4] bg-white px-2 text-xs"
              >
                <option value="status_changed">Status changed</option>
                <option value="task_created">Task created</option>
                <option value="task_overdue">Task overdue</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#323338] mb-1">
                Action
              </label>
              <select
                value={actionType}
                onChange={(e) =>
                  setActionType(e.target.value as BoardAutomation["actionType"])
                }
                className="h-8 w-full rounded-[4px] border border-[#c3c6d4] bg-white px-2 text-xs"
              >
                <option value="move_to_group">Move to group</option>
                <option value="notify_owner">Notify owner</option>
                <option value="set_priority">Set priority</option>
              </select>
            </div>
          </div>
          {triggerType === "status_changed" && (
            <div>
              <label className="block text-xs font-medium text-[#323338] mb-1">
                When status becomes
              </label>
              <select
                value={triggerStatus}
                onChange={(e) => setTriggerStatus(e.target.value as TaskStatus)}
                className="h-8 w-full rounded-[4px] border border-[#c3c6d4] bg-white px-2 text-xs"
              >
                <option value="done">Done</option>
                <option value="working_on_it">Working on it</option>
                <option value="stuck">Stuck</option>
                <option value="on_hold">On Hold</option>
              </select>
            </div>
          )}
          {actionType === "move_to_group" && (
            <div>
              <label className="block text-xs font-medium text-[#323338] mb-1">
                Destination Group Title
              </label>
              <Input
                value={targetGroupTitle}
                onChange={(e) => setTargetGroupTitle(e.target.value)}
                placeholder="Completed"
              />
            </div>
          )}
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={creating}>
              {creating ? "Saving..." : "Create Rule"}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
