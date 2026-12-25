"use client";

import React, { useEffect, useMemo, useState } from "react";
import Image from "next/image";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
  ShieldCheck,
  UserCheck,
} from "lucide-react";

type AuthMode = "login" | "accept_invite" | "forgot_password";

interface WaveMorphAuthCardProps {
  initialMode?: "login" | "accept_invite";
  initialToken?: string;
  initialError?: string | null;
}

interface ValidatedInviteInfo {
  email: string;
  fullName: string;
  department: string;
  designation: string;
  role: "admin" | "employee";
  expiresAt: string;
}

const STRICT_EMAIL_REGEX =
  /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)+$/;

function validateEmailClient(raw: string): string | null {
  const email = raw.trim();
  if (!email) return "Please enter your Vimi Magic email address.";
  if (!STRICT_EMAIL_REGEX.test(email)) {
    return "Enter a valid email address with a domain (e.g. name@vimimagic.com).";
  }
  const parts = email.split("@");
  const domain = parts[1] ?? "";
  const tld = domain.split(".").pop() ?? "";
  if (tld.length < 2) {
    return "Email domain must end with a valid top-level domain.";
  }
  return null;
}

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function WaveMorphAuthCard({
  initialMode = "login",
  initialToken = "",
  initialError = null,
}: WaveMorphAuthCardProps) {
  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [waveProgress, setWaveProgress] = useState(
    initialMode === "accept_invite" ? 1 : 0,
  );

  // Login form state
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [showLoginPassword, setShowLoginPassword] = useState(false);

  // Accept invite state
  const [inviteToken, setInviteToken] = useState(initialToken);
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteFullName, setInviteFullName] = useState("");
  const [invitePassword, setInvitePassword] = useState("");
  const [showInvitePassword, setShowInvitePassword] = useState(false);
  const [validatedInvite, setValidatedInvite] =
    useState<ValidatedInviteInfo | null>(null);
  const [tokenLookupLoading, setTokenLookupLoading] = useState(
    () => Boolean(initialToken.trim()),
  );

  // Forgot password state
  const [resetEmail, setResetEmail] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(initialError);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const isInviteSide = mode === "accept_invite";

  // Smooth requestAnimationFrame wave morphing (replicates video Bezier curve sweep)
  useEffect(() => {
    const target = isInviteSide ? 1 : 0;
    const start = waveProgress;
    if (Math.abs(target - start) < 0.001) return;

    const durationMs = 680;
    let rafId = 0;
    const startTime = performance.now();

    const frame = (now: number) => {
      const elapsed = now - startTime;
      const linear = Math.min(1, elapsed / durationMs);
      const eased = easeInOutCubic(linear);
      setWaveProgress(lerp(start, target, eased));
      if (linear < 1) {
        rafId = requestAnimationFrame(frame);
      }
    };

    rafId = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(rafId);
    // Intentionally animate from current rendered waveProgress on target change
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isInviteSide]);

  // Surface Supabase hash fragment errors (e.g. #error=access_denied&error_code=otp_expired)
  useEffect(() => {
    if (typeof window === "undefined") return;
    const rawHash = window.location.hash;
    if (!rawHash || !rawHash.includes("error")) return;
    const params = new URLSearchParams(rawHash.replace(/^#/, ""));
    const code = params.get("error_code") || params.get("error");
    if (code) {
      const message =
        code === "otp_expired"
          ? "This invitation link has expired or was already used. Ask an administrator to click Resend Invitation for a fresh link."
          : "This invitation link is invalid or denied. Please request a fresh invitation from an administrator.";
      setTimeout(() => setErrorMsg(message), 0);
    }
  }, []);

  // Auto-verify token if launched on /accept-invite?token=...
  useEffect(() => {
    const clean = initialToken.trim();
    if (!clean) return;
    let cancelled = false;
    fetch(`/api/auth/accept-invite?token=${encodeURIComponent(clean)}`)
      .then(async (res) => {
        const data = (await res.json()) as {
          valid?: boolean;
          invitation?: ValidatedInviteInfo;
          error?: string;
        };
        if (cancelled) return;
        if (!res.ok || !data.valid || !data.invitation) {
          setValidatedInvite(null);
          setErrorMsg(data.error ?? "Invalid or expired invitation link.");
          return;
        }
        setValidatedInvite(data.invitation);
        setInviteEmail(data.invitation.email);
        setInviteFullName(data.invitation.fullName);
        setErrorMsg(null);
      })
      .catch(() => {
        if (!cancelled) {
          setErrorMsg("Unable to verify invitation token.");
        }
      })
      .finally(() => {
        if (!cancelled) setTokenLookupLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [initialToken]);

  const svgWavePath = useMemo(() => {
    // Morphing organic curved wave separating light form half & dark brand half
    // At t = 0: wave occupies LEFT half (x: 0 -> ~445)
    // At t = 1: wave occupies RIGHT half (x: ~555 -> 1000)
    // Mid-sweep flexes control curves outward cleanly like the reference video
    const t = waveProgress;
    const flex = Math.sin(t * Math.PI) * 145;

    const topEdge = lerp(440, 560, t);
    const botEdge = lerp(430, 570, t);
    const ctrl1X = lerp(515, 485, t) + (t <= 0.5 ? flex : -flex * 0.45);
    const ctrl2X = lerp(365, 625, t) + (t <= 0.5 ? flex * 0.55 : -flex);

    if (t < 0.5) {
      return `M 0 0 L ${topEdge} 0 C ${ctrl1X} 195 ${ctrl2X} 410 ${botEdge} 600 L 0 600 Z`;
    }
    return `M ${topEdge} 0 L 1000 0 L 1000 600 L ${botEdge} 600 C ${ctrl2X} 410 ${ctrl1X} 195 ${topEdge} 0 Z`;
  }, [waveProgress]);

  async function handleVerifyToken() {
    const cleanToken = inviteToken.trim();
    if (!cleanToken) {
      setErrorMsg("Paste the invitation token from your email.");
      return;
    }
    setTokenLookupLoading(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const res = await fetch(
        `/api/auth/accept-invite?token=${encodeURIComponent(cleanToken)}`,
      );
      const data = (await res.json()) as {
        valid?: boolean;
        invitation?: ValidatedInviteInfo;
        error?: string;
      };
      if (!res.ok || !data.valid || !data.invitation) {
        setValidatedInvite(null);
        setErrorMsg(data.error ?? "Invalid invitation token.");
        return;
      }
      setValidatedInvite(data.invitation);
      setInviteEmail(data.invitation.email);
      setInviteFullName(data.invitation.fullName);
    } catch {
      setErrorMsg("Unable to validate invitation token right now.");
    } finally {
      setTokenLookupLoading(false);
    }
  }

  async function handleLoginSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    const emailErr = validateEmailClient(loginEmail);
    if (emailErr) {
      setErrorMsg(emailErr);
      return;
    }
    if (!loginPassword) {
      setErrorMsg("Please enter your password.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: loginEmail.trim(),
          password: loginPassword,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        redirectTo?: string;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        setErrorMsg(data.error ?? "Sign-in failed. Check your credentials.");
        return;
      }
      window.location.assign(data.redirectTo || "/my-work");
    } catch {
      setErrorMsg("Network error while signing in. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleAcceptInviteSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!inviteToken.trim()) {
      setErrorMsg("A valid invitation token is required.");
      return;
    }
    const emailErr = validateEmailClient(inviteEmail);
    if (emailErr) {
      setErrorMsg(emailErr);
      return;
    }
    if (invitePassword.length < 8) {
      setErrorMsg("Create a password of at least 8 characters.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/auth/accept-invite", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          token: inviteToken.trim(),
          email: inviteEmail.trim(),
          password: invitePassword,
          fullName: inviteFullName.trim() || undefined,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        redirectTo?: string;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        setErrorMsg(data.error ?? "Unable to accept invitation.");
        return;
      }
      window.location.assign(data.redirectTo || "/my-work");
    } catch {
      setErrorMsg("Network error while activating account.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleForgotPasswordSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    const emailErr = validateEmailClient(resetEmail);
    if (emailErr) {
      setErrorMsg(emailErr);
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: resetEmail.trim() }),
      });
      const data = (await res.json()) as { ok?: boolean; message?: string; error?: string };
      if (!res.ok) {
        setErrorMsg(data.error ?? "Could not send password reset email.");
        return;
      }
      setSuccessMsg(
        data.message ??
          "If that email exists in Vimi Magic, a reset link has been sent.",
      );
    } catch {
      setErrorMsg("Unable to request password reset.");
    } finally {
      setSubmitting(false);
    }
  }

  function switchMode(next: AuthMode) {
    setMode(next);
    setErrorMsg(null);
    setSuccessMsg(null);
  }

  return (
    <div className="min-h-screen bg-[#f4f6fa] flex items-center justify-center p-4 sm:p-6">
      <div className="relative w-full max-w-[980px] min-h-[600px] bg-white rounded-[26px] shadow-[0_24px_65px_-20px_rgba(11,35,71,0.22)] border border-[#e3e7f0] overflow-hidden flex flex-col md:flex-row">
        {/* Desktop Animated Organic Wave Layer */}
        <svg
          aria-hidden="true"
          viewBox="0 0 1000 600"
          preserveAspectRatio="none"
          className="hidden md:block absolute inset-0 w-full h-full pointer-events-none z-10"
        >
          <defs>
            <linearGradient id="vimiWaveGrad" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#091f3e" />
              <stop offset="55%" stopColor="#0052cc" />
              <stop offset="100%" stopColor="#0073ea" />
            </linearGradient>
          </defs>
          <path d={svgWavePath} fill="url(#vimiWaveGrad)" />
          <circle
            cx={lerp(115, 885, waveProgress)}
            cy="115"
            r="96"
            fill="rgba(255,255,255,0.05)"
          />
          <circle
            cx={lerp(300, 710, waveProgress)}
            cy="515"
            r="130"
            fill="rgba(0,200,117,0.08)"
          />
        </svg>

        {/* LEFT PANE: Brand Hero (in Login mode) OR Accept Invitation Form (in Invite mode) */}
        <div
          className={`relative z-20 w-full md:w-1/2 p-8 sm:p-11 flex flex-col justify-between transition-all duration-500 ${
            !isInviteSide
              ? "bg-gradient-to-br from-[#091f3e] via-[#0052cc] to-[#0073ea] md:bg-none text-white"
              : "bg-white md:bg-transparent text-[#323338]"
          }`}
        >
          {!isInviteSide ? (
            <div className="flex flex-col justify-between h-full md:pr-10">
              <div>
                <div className="inline-flex flex-col gap-1 bg-white rounded-2xl px-4 py-3 mb-8 shadow-sm">
                  <Image
                    src="/brand/vimimagic-logo.png"
                    alt="Vimi Magic"
                    width={196}
                    height={31}
                    className="h-8 w-auto object-contain"
                    priority
                  />
                  <div className="text-[11px] font-semibold tracking-wider uppercase text-[#0073ea]">
                    Vimi Workspace · Internal Operations
                  </div>
                </div>

                <h1 className="text-3xl sm:text-[34px] font-bold tracking-tight leading-tight text-white">
                  Plan. Manage. Deliver.
                </h1>
                <p className="mt-3 text-sm leading-relaxed text-blue-100/90 max-w-sm">
                  One invitation-only workspace for Vimi Magic boards, daily employee
                  check-ins, task approvals, and real-time reporting.
                </p>

                <div className="mt-7 space-y-2.5 text-xs text-blue-50/95">
                  <div className="flex items-center gap-2.5">
                    <ShieldCheck className="w-4 h-4 text-[#00c875] shrink-0" />
                    <span>Strict Admin & Employee role-protected access</span>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <UserCheck className="w-4 h-4 text-[#00c875] shrink-0" />
                    <span>Email-verified invitation onboarding only</span>
                  </div>
                </div>
              </div>

              <div className="pt-8 mt-8 border-t border-white/15">
                <p className="text-xs text-blue-100/90 mb-3">
                  Received a Vimi Magic team invitation?
                </p>
                <button
                  type="button"
                  onClick={() => switchMode("accept_invite")}
                  data-testid="switch-to-invite-btn"
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-white text-[#0b2347] font-semibold text-sm shadow-sm hover:bg-blue-50 transition-all cursor-pointer"
                >
                  <span>Accept Invitation</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          ) : (
            <div className="flex flex-col justify-center h-full md:pr-6">
              <div className="flex flex-col gap-1 mb-5">
                <Image
                  src="/brand/vimimagic-logo.png"
                  alt="Vimi Magic"
                  width={168}
                  height={27}
                  className="h-7 w-auto object-contain self-start"
                  priority
                />
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#0073ea]">
                  Invitation Onboarding
                </span>
              </div>

              <h2 className="text-2xl font-bold text-[#323338]">
                Activate Your Account
              </h2>
              <p className="text-xs text-[#676879] mt-1 mb-5">
                Enter your invitation token and set your Vimi Magic workspace password.
              </p>

              {errorMsg && (
                <div
                  role="alert"
                  className="mb-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700 flex items-start gap-2"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{errorMsg}</span>
                </div>
              )}

              {validatedInvite && (
                <div className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50/80 px-3.5 py-2.5 text-xs text-emerald-900 space-y-0.5">
                  <div className="font-semibold flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                    Invitation verified ({validatedInvite.role.toUpperCase()})
                  </div>
                  <div className="text-emerald-800/90">
                    {validatedInvite.department} · {validatedInvite.designation}
                  </div>
                </div>
              )}

              <form onSubmit={handleAcceptInviteSubmit} className="space-y-3.5">
                <div>
                  <label className="block text-xs font-medium text-[#323338] mb-1">
                    Invitation Token
                  </label>
                  <div className="flex gap-2">
                    <div className="relative flex-1">
                      <KeyRound className="w-4 h-4 text-[#676879] absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={inviteToken}
                        onChange={(e) => setInviteToken(e.target.value)}
                        placeholder="Paste token from invite link"
                        className="w-full h-10 pl-9 pr-3 rounded-xl border border-[#d0d4e4] text-sm focus:outline-none focus:border-[#0073ea]"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={handleVerifyToken}
                      disabled={tokenLookupLoading}
                      className="px-3 h-10 rounded-xl border border-[#d0d4e4] text-xs font-medium text-[#323338] hover:bg-[#f6f7fb] disabled:opacity-50"
                    >
                      {tokenLookupLoading ? "Checking..." : "Verify"}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#323338] mb-1">
                    Invited Email Address
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-[#676879] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="email"
                      value={inviteEmail}
                      onChange={(e) => setInviteEmail(e.target.value)}
                      readOnly={Boolean(validatedInvite)}
                      placeholder="employee@vimimagic.com"
                      className="w-full h-10 pl-9 pr-3 rounded-xl border border-[#d0d4e4] text-sm focus:outline-none focus:border-[#0073ea] read-only:bg-[#f6f7fb]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#323338] mb-1">
                    Full Name
                  </label>
                  <input
                    type="text"
                    value={inviteFullName}
                    onChange={(e) => setInviteFullName(e.target.value)}
                    placeholder="Your display name"
                    className="w-full h-10 px-3 rounded-xl border border-[#d0d4e4] text-sm focus:outline-none focus:border-[#0073ea]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#323338] mb-1">
                    Create Password (min. 8 chars)
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-[#676879] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type={showInvitePassword ? "text" : "password"}
                      value={invitePassword}
                      onChange={(e) => setInvitePassword(e.target.value)}
                      placeholder="At least 8 characters"
                      className="w-full h-10 pl-9 pr-10 rounded-xl border border-[#d0d4e4] text-sm focus:outline-none focus:border-[#0073ea]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowInvitePassword((v) => !v)}
                      aria-label="Toggle password visibility"
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-[#676879] hover:text-[#323338]"
                    >
                      {showInvitePassword ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full h-11 rounded-xl bg-[#0073ea] hover:bg-[#0060b9] text-white font-semibold text-sm transition-colors disabled:opacity-60 cursor-pointer"
                >
                  {submitting ? "Activating Account..." : "Complete Setup & Sign In"}
                </button>
              </form>
            </div>
          )}
        </div>

        {/* RIGHT PANE: Sign In / Reset Form (in Login mode) OR Brand Hero (in Invite mode) */}
        <div
          className={`relative z-20 w-full md:w-1/2 p-8 sm:p-11 flex flex-col justify-between transition-all duration-500 ${
            isInviteSide
              ? "bg-gradient-to-br from-[#091f3e] via-[#0052cc] to-[#0073ea] md:bg-none text-white"
              : "bg-white md:bg-transparent text-[#323338]"
          }`}
        >
          {!isInviteSide ? (
            <div className="flex flex-col justify-center h-full md:pl-6">
              {mode === "forgot_password" ? (
                <>
                  <button
                    type="button"
                    onClick={() => switchMode("login")}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0073ea] hover:underline mb-4 w-fit cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    Back to Sign In
                  </button>
                  <h2 className="text-2xl font-bold text-[#323338]">
                    Reset Password
                  </h2>
                  <p className="text-xs text-[#676879] mt-1 mb-5">
                    Enter your verified Vimi Magic email address to receive a recovery link.
                  </p>

                  {errorMsg && (
                    <div
                      role="alert"
                      className="mb-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700 flex items-start gap-2"
                    >
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{errorMsg}</span>
                    </div>
                  )}

                  {successMsg && (
                    <div className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-800 flex items-start gap-2">
                      <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{successMsg}</span>
                    </div>
                  )}

                  <form onSubmit={handleForgotPasswordSubmit} className="space-y-4">
                    <div>
                      <label className="block text-xs font-medium text-[#323338] mb-1.5">
                        Work Email
                      </label>
                      <div className="relative">
                        <Mail className="w-4 h-4 text-[#676879] absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="email"
                          value={resetEmail}
                          onChange={(e) => setResetEmail(e.target.value)}
                          placeholder="you@vimimagic.com"
                          className="w-full h-11 pl-9 pr-3 rounded-xl border border-[#d0d4e4] text-sm focus:outline-none focus:border-[#0073ea]"
                        />
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={submitting}
                      className="w-full h-11 rounded-xl bg-[#0073ea] hover:bg-[#0060b9] text-white font-semibold text-sm transition-colors disabled:opacity-60 cursor-pointer"
                    >
                      {submitting ? "Sending Reset Link..." : "Send Reset Link"}
                    </button>
                  </form>
                </>
              ) : (
                <>
                  <div className="flex items-center gap-2.5 mb-5 md:hidden">
                    <Image
                      src="/brand/vimimagic-logo.png"
                      alt="Vimi Magic"
                      width={168}
                      height={27}
                      className="h-7 w-auto object-contain"
                      priority
                    />
                  </div>

                  <span className="inline-flex w-fit items-center gap-1.5 px-2.5 py-1 rounded-full bg-blue-50 text-[#0073ea] text-[11px] font-semibold mb-3">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    Invitation-Only Employee Sign In
                  </span>
                  <h2 className="text-2xl font-bold text-[#323338]">
                    Sign in to Vimi Workspace
                  </h2>
                  <p className="text-xs text-[#676879] mt-1 mb-6">
                    Admins redirect to Admin Control Panel; employees redirect to My Work.
                  </p>

                  {errorMsg && (
                    <div
                      role="alert"
                      data-testid="login-error-alert"
                      className="mb-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700 flex items-start gap-2"
                    >
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{errorMsg}</span>
                    </div>
                  )}

                  {successMsg && (
                    <div className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-800 flex items-start gap-2">
                      <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{successMsg}</span>
                    </div>
                  )}

                  <form onSubmit={handleLoginSubmit} className="space-y-4" noValidate>
                    <div>
                      <label
                        htmlFor="vimi-login-email"
                        className="block text-xs font-medium text-[#323338] mb-1.5"
                      >
                        Work Email Address
                      </label>
                      <div className="relative">
                        <Mail className="w-4 h-4 text-[#676879] absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          id="vimi-login-email"
                          type="email"
                          autoComplete="email"
                          value={loginEmail}
                          onChange={(e) => setLoginEmail(e.target.value)}
                          placeholder="name@vimimagic.com"
                          className="w-full h-11 pl-9 pr-3 rounded-xl border border-[#d0d4e4] text-sm text-[#323338] focus:outline-none focus:border-[#0073ea] transition-colors"
                        />
                      </div>
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <label
                          htmlFor="vimi-login-password"
                          className="block text-xs font-medium text-[#323338]"
                        >
                          Password
                        </label>
                        <button
                          type="button"
                          onClick={() => switchMode("forgot_password")}
                          className="text-xs font-medium text-[#0073ea] hover:underline cursor-pointer"
                        >
                          Forgot password?
                        </button>
                      </div>
                      <div className="relative">
                        <Lock className="w-4 h-4 text-[#676879] absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          id="vimi-login-password"
                          type={showLoginPassword ? "text" : "password"}
                          autoComplete="current-password"
                          value={loginPassword}
                          onChange={(e) => setLoginPassword(e.target.value)}
                          placeholder="Enter your password"
                          className="w-full h-11 pl-9 pr-10 rounded-xl border border-[#d0d4e4] text-sm text-[#323338] focus:outline-none focus:border-[#0073ea] transition-colors"
                        />
                        <button
                          type="button"
                          onClick={() => setShowLoginPassword((v) => !v)}
                          aria-label="Toggle password visibility"
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-[#676879] hover:text-[#323338]"
                        >
                          {showLoginPassword ? (
                            <EyeOff className="w-4 h-4" />
                          ) : (
                            <Eye className="w-4 h-4" />
                          )}
                        </button>
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={submitting}
                      data-testid="login-submit-btn"
                      className="w-full h-11 rounded-xl bg-[#0073ea] hover:bg-[#0060b9] text-white font-semibold text-sm shadow-sm transition-all disabled:opacity-60 cursor-pointer"
                    >
                      {submitting ? "Verifying Credentials..." : "Sign In"}
                    </button>
                  </form>

                  <p className="mt-6 text-[11px] text-[#676879] text-center">
                    Public registration is disabled. New employees must be invited by a
                    Vimi Magic administrator.
                  </p>
                </>
              )}
            </div>
          ) : (
            <div className="flex flex-col justify-between h-full md:pl-10">
              <div>
                <div className="inline-flex flex-col gap-1 bg-white rounded-2xl px-4 py-3 mb-8 shadow-sm">
                  <Image
                    src="/brand/vimimagic-logo.png"
                    alt="Vimi Magic"
                    width={196}
                    height={31}
                    className="h-8 w-auto object-contain"
                  />
                  <div className="text-[11px] font-semibold tracking-wider uppercase text-[#0073ea]">
                    Team Onboarding
                  </div>
                </div>

                <h2 className="text-3xl font-bold tracking-tight leading-tight text-white">
                  Join the Vimi Magic Workspace
                </h2>
                <p className="mt-3 text-sm leading-relaxed text-blue-100/90 max-w-sm">
                  Once your admin issues an invitation link, set your password here to
                  access assigned boards, tasks, and daily check-ins.
                </p>
              </div>

              <div className="pt-8 mt-8 border-t border-white/15">
                <p className="text-xs text-blue-100/90 mb-3">
                  Already activated your Vimi Magic account?
                </p>
                <button
                  type="button"
                  onClick={() => switchMode("login")}
                  data-testid="switch-to-login-btn"
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-white text-[#0b2347] font-semibold text-sm shadow-sm hover:bg-blue-50 transition-all cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>Back to Sign In</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
