import { NextResponse } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { getAppOrigin, isSupabaseConfigured } from "@/lib/supabase/config";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const ALLOWED_OTP_TYPES = new Set<EmailOtpType>([
  "invite",
  "recovery",
  "magiclink",
  "email",
  "signup",
]);

function safeRelativePath(nextParam: string | null): string {
  if (!nextParam || !nextParam.startsWith("/") || nextParam.startsWith("//")) {
    return "/my-work";
  }
  return nextParam;
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const origin = getAppOrigin(request);
  const code = searchParams.get("code");
  const tokenHash = searchParams.get("token_hash");
  const rawType = searchParams.get("type") as EmailOtpType | null;
  const inviteToken = searchParams.get("token");
  const next = safeRelativePath(searchParams.get("next"));
  const errorParam = searchParams.get("error");
  const errorCode = searchParams.get("error_code");

  // Preserve token if callback carried an explicit Supabase error (e.g. otp_expired)
  if (errorParam || errorCode) {
    const isInvitePath = next.startsWith("/accept-invite") || Boolean(inviteToken);
    const dest = new URL(isInvitePath ? "/accept-invite" : "/login", origin);
    if (inviteToken) dest.searchParams.set("token", inviteToken);
    dest.searchParams.set("error", errorCode || errorParam || "auth_callback_failed");
    return NextResponse.redirect(dest.toString());
  }

  if (isSupabaseConfigured()) {
    const supabase = await createSupabaseServerClient();

    if (tokenHash && rawType && ALLOWED_OTP_TYPES.has(rawType)) {
      const { error: otpErr } = await supabase.auth.verifyOtp({
        token_hash: tokenHash,
        type: rawType,
      });
      if (otpErr) {
        const dest = new URL(
          rawType === "invite" ? "/accept-invite" : "/login",
          origin,
        );
        if (inviteToken) dest.searchParams.set("token", inviteToken);
        dest.searchParams.set("error", "otp_expired");
        return NextResponse.redirect(dest.toString());
      }
    } else if (code) {
      const { error: exchangeErr } = await supabase.auth.exchangeCodeForSession(code);
      if (exchangeErr) {
        const dest = new URL(
          next.startsWith("/accept-invite") ? "/accept-invite" : "/login",
          origin,
        );
        if (inviteToken) dest.searchParams.set("token", inviteToken);
        dest.searchParams.set("error", "auth_callback_failed");
        return NextResponse.redirect(dest.toString());
      }
    }
  }

  const finalUrl = new URL(next, origin);
  if (inviteToken && !finalUrl.searchParams.has("token")) {
    finalUrl.searchParams.set("token", inviteToken);
  }
  return NextResponse.redirect(finalUrl.toString());
}
