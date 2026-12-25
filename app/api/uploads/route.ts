import { basename } from "node:path";
import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { requireAuthenticatedProfile } from "@/lib/services/rbac-server";

const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

export async function POST(request: Request) {
  const auth = await requireAuthenticatedProfile();
  if (!auth.ok) {
    return NextResponse.json(
      { error: auth.error, code: auth.code },
      { status: auth.status },
    );
  }

  try {
    const formData = await request.formData();
    const file = formData.get("file");
    const taskId = String(formData.get("taskId") ?? "").trim();
    if (!(file instanceof File) || !taskId) {
      return NextResponse.json(
        { error: "Both file and taskId are required" },
        { status: 400 },
      );
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      return NextResponse.json(
        { error: "File exceeds 10 MB upload limit" },
        { status: 400 },
      );
    }

    const admin = createSupabaseAdminClient();
    const { data: task } = await admin
      .from("tasks")
      .select("id, board_id, owner_id, assignee_ids, created_by")
      .eq("id", taskId)
      .maybeSingle();

    if (!task) {
      return NextResponse.json({ error: "Task not found" }, { status: 404 });
    }

    if (auth.context.profile.role === "employee") {
      const assignees = Array.isArray(task.assignee_ids) ? task.assignee_ids : [];
      const canUpload =
        task.owner_id === auth.context.userId ||
        task.created_by === auth.context.userId ||
        assignees.includes(auth.context.userId);
      if (!canUpload) {
        return NextResponse.json(
          { error: "You can only attach files to tasks assigned to you." },
          { status: 403 },
        );
      }
    }

    const safeName = basename(file.name).replace(/[^a-zA-Z0-9._-]/g, "_");
    const objectKey = `${taskId}/${randomUUID()}-${safeName}`;
    const bytes = Buffer.from(await file.arrayBuffer());

    const uploadRes = await admin.storage
      .from("task-attachments")
      .upload(objectKey, bytes, {
        contentType: file.type || "application/octet-stream",
        upsert: false,
      });

    if (uploadRes.error) {
      return NextResponse.json(
        { error: uploadRes.error.message },
        { status: 500 },
      );
    }

    const insertRes = await admin
      .from("task_attachments")
      .insert({
        task_id: taskId,
        file_name: file.name,
        file_path: objectKey,
        mime_type: file.type || "application/octet-stream",
        size_bytes: file.size,
        uploaded_by: auth.context.userId,
      })
      .select()
      .single();

    if (insertRes.error) {
      return NextResponse.json(
        { error: insertRes.error.message },
        { status: 500 },
      );
    }

    await admin.from("task_activity").insert({
      board_id: task.board_id,
      task_id: taskId,
      actor_id: auth.context.userId,
      action: "attachment_uploaded",
      entity_type: "task",
      summary: `${auth.context.profile.fullName} uploaded "${file.name}"`,
    });

    return NextResponse.json({ ok: true, attachment: insertRes.data });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Upload failed" },
      { status: 500 },
    );
  }
}

export async function GET(request: Request) {
  const auth = await requireAuthenticatedProfile();
  if (!auth.ok) {
    return NextResponse.json(
      { error: auth.error, code: auth.code },
      { status: auth.status },
    );
  }

  const { searchParams } = new URL(request.url);
  const relPath = searchParams.get("path");
  if (!relPath || relPath.includes("..")) {
    return NextResponse.json({ error: "Invalid file path" }, { status: 400 });
  }

  const admin = createSupabaseAdminClient();
  if (auth.context.profile.role === "employee") {
    const { data: att } = await admin
      .from("task_attachments")
      .select("task_id")
      .eq("file_path", relPath)
      .maybeSingle();

    if (att?.task_id) {
      const { data: task } = await admin
        .from("tasks")
        .select("owner_id, assignee_ids, created_by, board_id")
        .eq("id", att.task_id)
        .maybeSingle();
      const assignees = Array.isArray(task?.assignee_ids) ? task.assignee_ids : [];
      const isAllowed =
        task?.owner_id === auth.context.userId ||
        task?.created_by === auth.context.userId ||
        assignees.includes(auth.context.userId);
      if (!isAllowed) {
        return NextResponse.json(
          { error: "Access denied for this attachment" },
          { status: 403 },
        );
      }
    }
  }

  const { data, error } = await admin.storage
    .from("task-attachments")
    .createSignedUrl(relPath, 60);
  if (error || !data) {
    return NextResponse.json({ error: "File not found" }, { status: 404 });
  }
  return NextResponse.redirect(data.signedUrl);
}
