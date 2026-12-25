"use client";

import React, { useState } from "react";
import { BookOpen, FileText, Plus, Search } from "lucide-react";
import { useWorkspaceStore } from "@/hooks/useWorkspaceStore";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { formatShortDate } from "@/lib/utils/dates";

export default function KnowledgeFilesPage() {
  const { state, createKnowledge } = useWorkspaceStore();
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("Operations");
  const [content, setContent] = useState("");

  if (!state) return null;

  const docs = state.knowledgeFiles.filter(
    (d) =>
      !query.trim() ||
      d.title.toLowerCase().includes(query.toLowerCase()) ||
      d.content.toLowerCase().includes(query.toLowerCase()),
  );

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !content.trim()) return;
    await createKnowledge({
      title: title.trim(),
      category: category.trim() || "General",
      content: content.trim(),
    });
    setTitle("");
    setContent("");
    setOpen(false);
  };

  return (
    <div className="flex-1 overflow-y-auto bg-white p-5 sm:p-7 pb-20 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#e6e9ef] pb-4">
        <div className="flex items-center gap-2.5">
          <BookOpen className="h-5 w-5 text-[#0073ea]" />
          <div>
            <h1 className="text-[20px] font-semibold text-[#323338]">
              Knowledge Files
            </h1>
            <p className="text-xs text-[#676879]">
              Internal Vimi Magic SOPs, brand playbooks, and project documentation.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex h-8 items-center gap-1.5 rounded-[4px] border border-[#c3c6d4] px-2.5">
            <Search className="h-3.5 w-3.5 text-[#676879]" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search docs..."
              className="w-36 text-xs focus:outline-none"
            />
          </div>
          <Button variant="primary" onClick={() => setOpen(true)}>
            <Plus className="h-3.5 w-3.5" />
            New Document
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {docs.map((doc) => (
          <div
            key={doc.id}
            className="rounded-[8px] border border-[#d0d4e4] p-4 space-y-2 hover:border-[#0073ea] transition-colors"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2">
                <FileText className="h-4 w-4 text-[#0073ea] shrink-0" />
                <h2 className="text-sm font-semibold text-[#323338]">
                  {doc.title}
                </h2>
              </div>
              <span className="rounded bg-[#eef5ff] px-2 py-0.5 text-[10.5px] font-semibold text-[#0073ea]">
                {doc.category}
              </span>
            </div>
            <p className="text-xs text-[#676879] leading-relaxed whitespace-pre-wrap">
              {doc.content}
            </p>
            <div className="text-[11px] text-[#9699a6] pt-1">
              Updated {formatShortDate(doc.updatedAt)}
            </div>
          </div>
        ))}
      </div>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="New Knowledge Document"
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleCreate} className="space-y-3">
          <div>
            <label className="block text-xs font-medium text-[#323338] mb-1">
              Document Title
            </label>
            <Input
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Client Onboarding Checklist"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#323338] mb-1">
              Category
            </label>
            <Input
              value={category}
              onChange={(e) => setCategory(e.target.value)}
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#323338] mb-1">
              Content
            </label>
            <textarea
              required
              rows={5}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              className="w-full rounded border border-[#c3c6d4] p-2 text-xs"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary">
              Save Document
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
