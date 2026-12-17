"use client";

import Image from "next/image";
import { useSession, signIn } from "next-auth/react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

interface AuthOptions {
  sso: boolean;
  otp: boolean;
  password: boolean;
}

export default function Home() {
  const { data: session, status } = useSession();
  const router = useRouter();

  const [options, setOptions] = useState<AuthOptions>({
    sso: true,
    otp: true,
    password: true,
  });
  const [expanded, setExpanded] = useState(false);
  const [mode, setMode] = useState<"otp" | "password">("otp");
  const [step, setStep] = useState<"email" | "code">("email");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [fieldError, setFieldError] = useState("");
  const [cardError, setCardError] = useState("");
  const [busy, setBusy] = useState(false);
  const [resendLeft, setResendLeft] = useState(0);

  useEffect(() => {
    if (session) {
      router.push("/log-sheet");
    }
  }, [session, router]);

  useEffect(() => {
    let active = true;
    fetch("/api/auth/options")
      .then((res) => (res.ok ? res.json() : null))
      .then((data: AuthOptions | null) => {
        if (!active || !data) return;
        setOptions(data);
        if (!data.sso) {
          setExpanded(true);
        }
        if (!data.otp && data.password) {
          setMode("password");
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (resendLeft <= 0) return;
    const timer = setInterval(() => {
      setResendLeft((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [resendLeft]);

  async function requestOtp(e?: React.FormEvent) {
    if (e) e.preventDefault();
    setFieldError("");
    setCardError("");

    const trimmed = email.trim().toLowerCase();
    if (!trimmed || !trimmed.includes("@")) {
      setFieldError("請輸入有效電郵地址 · Please enter a valid email address.");
      return;
    }

    setBusy(true);
    try {
      const res = await fetch("/api/auth/otp/request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: trimmed }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        code?: string;
        retryIn?: number;
        resendAfterSec?: number;
      };

      if (!res.ok) {
        if (res.status === 404 || data.code === "not_registered" || data.code === "use_sso") {
          setFieldError(data.error || "此電郵尚未登記 · Email not yet registered.");
        } else {
          setCardError(data.error || "未能寄出驗證碼 · Could not send sign-in code.");
          if (data.retryIn) setResendLeft(data.retryIn);
        }
        return;
      }

      setEmail(trimmed);
      setCode("");
      setStep("code");
      setResendLeft(data.resendAfterSec || 60);
    } catch {
      setCardError("網絡錯誤，請稍後再試。 · Network error — please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function verifyCode(e: React.FormEvent) {
    e.preventDefault();
    setCardError("");
    const digits = code.replace(/\D/g, "");
    if (digits.length !== 6) {
      setCardError("驗證碼不正確或已過期 · The code is wrong or has expired.");
      return;
    }

    setBusy(true);
    try {
      const res = await signIn("email-otp", {
        email: email.trim().toLowerCase(),
        code: digits,
        redirect: false,
      });
      if (!res || res.error) {
        setCardError("驗證碼不正確或已過期 · The code is wrong or has expired.");
        return;
      }
      router.push("/log-sheet");
    } finally {
      setBusy(false);
    }
  }

  async function signInWithPassword(e: React.FormEvent) {
    e.preventDefault();
    setCardError("");
    if (!email.trim() || !password) {
      setCardError("請輸入電郵及密碼 · Please enter your email and password.");
      return;
    }

    setBusy(true);
    try {
      const res = await signIn("email-password", {
        email: email.trim().toLowerCase(),
        password,
        redirect: false,
      });
      if (!res || res.error) {
        setCardError("電郵或密碼不正確 · Invalid email or password.");
        return;
      }
      router.push("/log-sheet");
    } finally {
      setBusy(false);
    }
  }

  if (status === "loading") {
    return (
      <div className="ov-login-backdrop">
        <div className="ov-login-box">
          <div className="text-gray-500">Loading...</div>
        </div>
      </div>
    );
  }

  return (
    <div className="ov-login-backdrop">
      <div className="ov-login-box">
        <div className="ov-login-brand">
          <Image
            src="/aeon_banner.png"
            alt="AEON delight"
            width={180}
            height={50}
            priority
          />
          <div className="ov-login-l1">文件記錄</div>
          <div className="ov-login-l2">AEON Document Log</div>
        </div>

        {options.sso && (
          <button
            type="button"
            onClick={() => signIn("microsoft-entra-id")}
            className="ov-sso-btn"
          >
            <svg width="20" height="20" viewBox="0 0 21 21" aria-hidden="true">
              <rect x="1" y="1" width="9" height="9" fill="#f25022" />
              <rect x="11" y="1" width="9" height="9" fill="#7fba00" />
              <rect x="1" y="11" width="9" height="9" fill="#00a4ef" />
              <rect x="11" y="11" width="9" height="9" fill="#ffb900" />
            </svg>
            <span>
              使用 永旺永樂(亞洲) 帳戶登入
              <br />
              Sign in with AEON Delight (Asia) Account
            </span>
          </button>
        )}

        {(options.otp || options.password) && (
          <div className="mt-5 pt-4 border-t border-stone-200 text-left">
            {options.sso && (
              <button
                type="button"
                onClick={() => {
                  setExpanded((v) => !v);
                  setFieldError("");
                  setCardError("");
                }}
                className="w-full text-center text-xs text-stone-500 hover:text-stone-800 transition-colors cursor-pointer"
              >
                使用電郵驗證碼登入 · Sign in with an email code {expanded ? "⌃" : "⌄"}
              </button>
            )}

            {expanded && (
              <div className="mt-4">
                {mode === "otp" && options.otp ? (
                  step === "email" ? (
                    <form onSubmit={requestOtp} className="space-y-3">
                      <div>
                        <label className="block text-xs font-semibold text-stone-600 mb-1">
                          電郵地址 · Email
                        </label>
                        <input
                          type="email"
                          value={email}
                          onChange={(e) => {
                            setEmail(e.target.value);
                            if (fieldError) setFieldError("");
                          }}
                          placeholder="name@example.com"
                          autoComplete="email"
                          className={`w-full rounded-lg border px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#FFCC00] ${
                            fieldError ? "border-red-500 bg-red-50/30" : "border-stone-300"
                          }`}
                          required
                        />
                        {fieldError && (
                          <div className="mt-2 rounded-lg border border-red-400 bg-red-50 px-3 py-2 text-xs text-red-700">
                            {fieldError}
                          </div>
                        )}
                      </div>
                      <button
                        type="submit"
                        disabled={busy}
                        className="w-full rounded-lg bg-[#90207a] hover:bg-[#771965] text-white font-semibold py-2.5 text-sm transition-colors cursor-pointer disabled:opacity-50"
                      >
                        {busy ? "寄出中… · Sending…" : "寄出驗證碼 · Send code"}
                      </button>
                    </form>
                  ) : (
                    <form onSubmit={verifyCode} className="space-y-3">
                      <div className="rounded-lg border border-green-300 bg-green-50 px-3 py-2 text-xs text-green-800 leading-relaxed">
                        驗證碼已寄至 <strong>{email}</strong>，請查收（包括垃圾郵件）。 · A code
                        has been sent to <strong>{email}</strong> — check your inbox (and junk
                        folder).
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-stone-600 mb-1">
                          6 位驗證碼 · 6-digit code
                        </label>
                        <input
                          type="text"
                          inputMode="numeric"
                          autoComplete="one-time-code"
                          maxLength={6}
                          value={code}
                          onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                          placeholder="000000"
                          className="w-full rounded-lg border border-stone-300 px-3 py-2.5 text-center text-2xl font-bold tracking-[0.4em] text-[#1e3a5f] focus:outline-none focus:ring-2 focus:ring-[#FFCC00]"
                          required
                        />
                      </div>
                      <button
                        type="submit"
                        disabled={busy || code.length !== 6}
                        className="w-full rounded-lg bg-[#90207a] hover:bg-[#771965] text-white font-semibold py-2.5 text-sm transition-colors cursor-pointer disabled:opacity-50"
                      >
                        {busy ? "驗證中… · Signing in…" : "登入 · Sign in"}
                      </button>
                      <div className="flex items-center justify-between text-xs pt-1">
                        <button
                          type="button"
                          disabled={busy || resendLeft > 0}
                          onClick={() => requestOtp()}
                          className="text-stone-600 hover:text-stone-900 disabled:text-stone-400 cursor-pointer disabled:cursor-not-allowed"
                        >
                          {resendLeft > 0
                            ? `重新寄出 · Resend (${resendLeft}s)`
                            : "重新寄出 · Resend"}
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => {
                            setStep("email");
                            setCode("");
                            setCardError("");
                            setFieldError("");
                          }}
                          className="text-stone-600 hover:text-stone-900 cursor-pointer"
                        >
                          更改電郵 · Change email
                        </button>
                      </div>
                    </form>
                  )
                ) : (
                  <form onSubmit={signInWithPassword} className="space-y-3">
                    <div>
                      <label className="block text-xs font-semibold text-stone-600 mb-1">
                        電郵地址 · Email
                      </label>
                      <input
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="name@example.com"
                        autoComplete="email"
                        className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#FFCC00]"
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-stone-600 mb-1">
                        密碼 · Password
                      </label>
                      <input
                        type="password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        autoComplete="current-password"
                        className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#FFCC00]"
                        required
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={busy}
                      className="w-full rounded-lg bg-[#90207a] hover:bg-[#771965] text-white font-semibold py-2.5 text-sm transition-colors cursor-pointer disabled:opacity-50"
                    >
                      {busy ? "登入中… · Signing in…" : "登入 · Sign in"}
                    </button>
                  </form>
                )}

                {options.otp && options.password && (
                  <div className="mt-3 text-center">
                    <button
                      type="button"
                      onClick={() => {
                        setMode((m) => (m === "otp" ? "password" : "otp"));
                        setCardError("");
                        setFieldError("");
                      }}
                      className="text-xs text-stone-500 hover:text-stone-800 underline cursor-pointer"
                    >
                      {mode === "otp"
                        ? "改用密碼登入 · Use a password instead"
                        : "改用電郵驗證碼登入 · Use an email code instead"}
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {cardError && (
          <div className="mt-4 rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-xs text-red-700 text-left">
            {cardError}
          </div>
        )}
      </div>
    </div>
  );
}
