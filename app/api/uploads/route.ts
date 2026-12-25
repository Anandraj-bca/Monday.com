import { mkdir, readFile, writeFile } from "node:fs/promises";
import { basename, join } from "node:path";
import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { getLocalUploadsDir, mutateLocalWorkspace } from "@/lib/services/local-store";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

export async function POST(request: Request) {
  try {
    const formData = await request.formData();
    const file = formData.get("file");
    const taskId = String(formData.get("taskId") ?? "");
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

    const safeName = basename(file.name).replace(/[^a-zA-Z0-9._-]/g, "_");
    const objectKey = `${taskId}/${randomUUID()}-${safeName}`;
    const bytes = Buffer.from(await file.arrayBuffer());

    if (isSupabaseConfigured()) {
      const supabase = await createSupabaseServerClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
      }
      const uploadRes = await supabase.storage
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

      const insertRes = await supabase
        .from("task_attachments")
        .insert({
          task_id: taskId,
          file_name: file.name,
          file_path: objectKey,
          mime_type: file.type || "application/octet-stream",
          size_bytes: file.size,
          uploaded_by: user.id,
        })
        .select()
        .single();

      if (insertRes.error) {
        return NextResponse.json(
          { error: insertRes.error.message },
          { status: 500 },
        );
      }

      return NextResponse.json({ ok: true, attachment: insertRes.data });
    }

    const uploadsDir = getLocalUploadsDir();
    await mkdir(join(uploadsDir, taskId), { recursive: true });
    const fullDiskPath = join(uploadsDir, objectKey);
    await writeFile(fullDiskPath, bytes);
    const fileUrl = `/api/uploads?path=${encodeURIComponent(objectKey)}`;

    const state = await mutateLocalWorkspace({
      type: "add_attachment",
      payload: {
        taskId,
        fileName: file.name,
        filePath: fileUrl,
        mimeType: file.type || "application/octet-stream",
        sizeBytes: file.size,
      },
    });

    return NextResponse.json({ ok: true, state });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Upload failed" },
      { status: 500 },
    );
  }
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const relPath = searchParams.get("path");
  if (!relPath || relPath.includes("..")) {
    return NextResponse.json({ error: "Invalid file path" }, { status: 400 });
  }

  if (isSupabaseConfigured()) {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.storage
      .from("task-attachments")
      .createSignedUrl(relPath, 60);
    if (error || !data) {
      return NextResponse.json({ error: "File not found" }, { status: 404 });
    }
    return NextResponse.redirect(data.signedUrl);
  }

  try {
    const fullPath = join(getLocalUploadsDir(), relPath);
    const data = await readFile(fullPath);
    const fileName = basename(relPath).replace(/^[^-]+-/, "");
    return new NextResponse(data, {
      headers: {
        "Content-Disposition": `inline; filename="${fileName}"`,
        "Content-Type": "application/octet-stream",
      },
    });
  } catch {
    return NextResponse.json({ error: "File not found" }, { status: 404 });
  }
}
