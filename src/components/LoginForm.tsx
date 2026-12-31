"use client";

import { useState, useEffect, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  Wrench,
  Lock,
  Mail,
  Eye,
  EyeOff,
  AlertCircle,
  ArrowRight,
  Database,
  ShieldCheck,
  CheckCircle2,
  ArrowLeft,
  UserPlus,
  User,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import {
  MIN_PASSWORD_LENGTH,
  resolveLoginIdentifier,
} from "@/lib/auth-identifier";

interface LoginFormProps {
  isSupabaseConfigured: boolean;
  initialUnauthorized?: boolean;
  initialCallbackError?: boolean;
}

export function LoginForm({
  isSupabaseConfigured,
  initialUnauthorized = false,
  initialCallbackError = false,
}: LoginFormProps) {
  const router = useRouter();
  const [view, setView] = useState<"login" | "forgot" | "register">("login");
  const [fullName, setFullName] = useState("");
  const [identifier, setIdentifier] = useState("");
  const [resetEmail, setResetEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(
    initialUnauthorized
      ? "บัญชีนี้ยังไม่ได้รับสิทธิ์เข้าใช้งาน หรือถูกระงับสิทธิ์ กรุณาติดต่อเจ้าของอู่"
      : initialCallbackError
        ? "ลิงก์ยืนยันตัวตนไม่ถูกต้องหรือหมดอายุแล้ว กรุณาลองใหม่อีกครั้ง"
        : null
  );

  useEffect(() => {
    if (!initialUnauthorized || !isSupabaseConfigured) return;
    const supabase = createClient();
    void supabase.auth.signOut();
  }, [initialUnauthorized, isSupabaseConfigured]);

  async function handleLoginSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setInfoMessage(null);

    if (!isSupabaseConfigured) {
      setError("ยังไม่ได้ตั้งค่าการเชื่อมต่อ Supabase ในระบบ");
      return;
    }

    const resolved = resolveLoginIdentifier(identifier);
    if (!resolved.ok) {
      setError(resolved.error);
      return;
    }

    setLoading(true);
    try {
      const supabase = createClient();
      const { data, error: signInError } =
        await supabase.auth.signInWithPassword({
          email: resolved.authEmail,
          password,
        });

      if (signInError || !data.user) {
        setError("ไอดี (ID) หรือรหัสผ่านไม่ถูกต้อง กรุณาตรวจสอบอีกครั้ง");
        return;
      }

      // ตรวจสอบสิทธิ์จากตาราง public.admin_users (ไม่ใช้ user_metadata)
      const { data: adminRecord, error: adminError } = await supabase
        .from("admin_users")
        .select("user_id, is_active")
        .eq("user_id", data.user.id)
        .maybeSingle();

      if (adminError || !adminRecord || !adminRecord.is_active) {
        await supabase.auth.signOut();
        setError(
          adminRecord && !adminRecord.is_active
            ? "บัญชีนี้กำลังรอเจ้าของอู่อนุมัติสิทธิ์ หรือถูกระงับการใช้งาน กรุณาติดต่อเจ้าของอู่"
            : "บัญชีนี้ยังไม่ได้รับสิทธิ์เข้าใช้งานระบบ อู่ ป.เซอร์วิส กรุณาติดต่อเจ้าของอู่"
        );
        return;
      }

      router.replace("/");
      router.refresh();
    } catch {
      setError("เกิดข้อผิดพลาดในการเชื่อมต่อ กรุณาลองใหม่อีกครั้ง");
    } finally {
      setLoading(false);
    }
  }

  async function handleForgotSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setInfoMessage(null);

    if (!isSupabaseConfigured) {
      setError("ยังไม่ได้ตั้งค่าการเชื่อมต่อ Supabase ในระบบ");
      return;
    }
    if (!resetEmail.trim() || !resetEmail.includes("@")) {
      setError("กรุณากรอกอีเมลที่ใช้ลงทะเบียน (สำหรับบัญชีที่ใช้อีเมล)");
      return;
    }

    setLoading(true);
    try {
      const supabase = createClient();
      const redirectTo = `${window.location.origin}/auth/callback?next=/reset-password`;
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(
        resetEmail.trim(),
        { redirectTo }
      );
      if (resetError) {
        setError("ไม่สามารถส่งอีเมลรีเซ็ตรหัสผ่านได้ กรุณาลองใหม่ภายหลัง");
        return;
      }
      setInfoMessage(
        "ส่งลิงก์ตั้งรหัสผ่านใหม่ไปยังอีเมลของคุณแล้ว กรุณาตรวจสอบกล่องข้อความ (รวมถึงโฟลเดอร์ Spam)"
      );
    } catch {
      setError("เกิดข้อผิดพลาดในการเชื่อมต่อ กรุณาลองใหม่อีกครั้ง");
    } finally {
      setLoading(false);
    }
  }

  async function handleRegisterSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setInfoMessage(null);

    if (!isSupabaseConfigured) {
      setError("ยังไม่ได้ตั้งค่าการเชื่อมต่อ Supabase ในระบบ");
      return;
    }
    if (!fullName.trim()) {
      setError("กรุณากรอกชื่อเล่นหรือชื่อ-นามสกุลของคุณ");
      return;
    }
    const resolved = resolveLoginIdentifier(identifier);
    if (!resolved.ok) {
      setError(resolved.error);
      return;
    }
    if (password.length < MIN_PASSWORD_LENGTH) {
      setError(`รหัสผ่านต้องมีอย่างน้อย ${MIN_PASSWORD_LENGTH} ตัวอักษร`);
      return;
    }
    if (password !== confirmPassword) {
      setError("รหัสผ่านและการยืนยันรหัสผ่านไม่ตรงกัน");
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          full_name: fullName.trim(),
          identifier: identifier.trim(),
          password,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        message?: string;
      };
      if (!res.ok || !data.ok) {
        setError(data.error ?? "สมัครสมาชิกไม่สำเร็จ กรุณาลองใหม่");
        return;
      }
      setFullName("");
      setPassword("");
      setConfirmPassword("");
      setView("login");
      setInfoMessage(
        data.message ??
          "ส่งคำขอสมัครสมาชิกเรียบร้อยแล้ว กรุณารอเจ้าของอู่อนุมัติก่อนเข้าสู่ระบบ"
      );
    } catch {
      setError("เกิดข้อผิดพลาดในการเชื่อมต่อ กรุณาลองใหม่อีกครั้ง");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="min-h-screen flex flex-col lg:flex-row bg-slate-950">
      {/* Left Brand Panel */}
      <section className="relative overflow-hidden lg:w-1/2 bg-gradient-to-br from-slate-900 via-slate-900 to-slate-950 text-white px-6 py-10 lg:p-16 flex flex-col justify-between border-b lg:border-b-0 lg:border-r border-slate-800">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -right-24 h-72 w-72 rounded-full bg-orange-500/15 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-24 -left-24 h-72 w-72 rounded-full bg-amber-500/10 blur-3xl"
        />

        <div className="relative z-10 flex items-center gap-3.5">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-orange-600 shadow-lg shadow-orange-600/30">
            <Wrench className="h-6 w-6 text-white" />
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-orange-400">
              PS WAREHOUSE
            </p>
            <h1 className="text-xl font-bold tracking-tight text-white">
              อู่ ป.เซอร์วิส
            </h1>
          </div>
        </div>

        <div className="relative z-10 my-8 lg:my-0 max-w-md">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-orange-500/15 px-3 py-1 text-xs font-medium text-orange-300 ring-1 ring-inset ring-orange-500/30 mb-4">
            <ShieldCheck className="h-3.5 w-3.5" />
            ระบบคลังอะไหล่และบริหารงานซ่อมปลอดภัยเต็มรูปแบบ
          </span>
          <h2 className="text-2xl sm:text-3xl lg:text-4xl font-bold leading-snug tracking-tight">
            คุมสต๊อก เปิดใบงานซ่อม และติดตามประวัติรถได้ทุกเครื่อง
          </h2>
          <p className="mt-3 text-sm sm:text-base text-slate-300 leading-relaxed">
            เข้าสู่ระบบด้วยบัญชีผู้ดูแลหรือบัญชีช่างของอู่ ป.เซอร์วิส
            ข้อมูลทั้งหมดซิงก์แบบเรียลไทม์บนฐานข้อมูล Supabase พร้อมระบบแบ่งสิทธิ์ความปลอดภัย
          </p>

          <ul className="mt-6 hidden sm:grid grid-cols-1 gap-3 text-sm text-slate-300">
            <li className="flex items-center gap-2.5">
              <CheckCircle2 className="h-4 w-4 text-orange-400 shrink-0" />
              <span>แยกสิทธิ์ เจ้าของอู่ (Owner) และ ช่าง (Staff) ระดับฐานข้อมูล</span>
            </li>
            <li className="flex items-center gap-2.5">
              <CheckCircle2 className="h-4 w-4 text-orange-400 shrink-0" />
              <span>ตัดสต๊อกอัตโนมัติจากใบงานซ่อม พร้อมพิมพ์ใบเสนอราคา/ใบเสร็จ</span>
            </li>
            <li className="flex items-center gap-2.5">
              <CheckCircle2 className="h-4 w-4 text-orange-400 shrink-0" />
              <span>รายงานประจำเดือน อะไหล่ใกล้หมด และส่งแจ้งเตือน LINE</span>
            </li>
          </ul>
        </div>

        <p className="relative z-10 hidden lg:block text-xs text-slate-500">
          © {new Date().getFullYear()} อู่ ป.เซอร์วิส — PSWareHouse System
        </p>
      </section>

      {/* Right Login Card */}
      <section className="flex-1 flex items-center justify-center bg-slate-50 px-4 py-8 sm:px-8 lg:p-16">
        <div className="w-full max-w-md">
          <div className="rounded-3xl bg-white p-6 sm:p-8 shadow-xl shadow-slate-200/70 ring-1 ring-slate-200/80">
            <div className="mb-6">
              <h2 className="text-2xl font-bold text-slate-900">
                {view === "login"
                  ? "เข้าสู่ระบบผู้ใช้งาน"
                  : view === "register"
                    ? "สมัครบัญชีพนักงานใหม่"
                    : "ลืมรหัสผ่าน"}
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                {view === "login"
                  ? "กรอกไอดี (ID) และรหัสผ่านของ อู่ ป.เซอร์วิส"
                  : view === "register"
                    ? "ตั้งไอดีและรหัสผ่านง่ายๆ แล้วรอเจ้าของอู่กดอนุมัติ"
                    : "หากใช้ไอดี (ID) แจ้งเจ้าของอู่เปลี่ยนรหัสให้ได้ทันที"}
              </p>
            </div>

            {!isSupabaseConfigured ? (
              <div className="mb-6 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">
                <div className="flex items-start gap-2.5">
                  <Database className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
                  <div className="space-y-1.5">
                    <p className="font-bold">
                      กรุณาเชื่อมต่อ Supabase ก่อนเข้าสู่ระบบ
                    </p>
                    <p className="text-xs leading-relaxed text-amber-900">
                      ระบบทำงานในโหมด Login เต็มรูปแบบ กรุณาตั้งค่าตัวแปร{" "}
                      <code className="rounded bg-amber-100 px-1 py-0.5 font-mono">
                        NEXT_PUBLIC_SUPABASE_URL
                      </code>{" "}
                      และ{" "}
                      <code className="rounded bg-amber-100 px-1 py-0.5 font-mono">
                        NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
                      </code>{" "}
                      ในไฟล์ <code className="font-mono">.env.local</code> หรือ
                      Vercel Environment Variables แล้วรัน{" "}
                      <code className="font-mono">supabase/schema.sql</code>
                    </p>
                  </div>
                </div>
              </div>
            ) : null}

            {infoMessage ? (
              <div
                role="status"
                className="mb-5 flex items-start gap-2.5 rounded-2xl border border-emerald-200 bg-emerald-50 p-3.5 text-sm text-emerald-800"
              >
                <CheckCircle2 className="h-5 w-5 shrink-0 mt-0.5 text-emerald-600" />
                <span>{infoMessage}</span>
              </div>
            ) : null}

            {error ? (
              <div
                role="alert"
                className="mb-5 flex items-start gap-2.5 rounded-2xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-700"
              >
                <AlertCircle className="h-5 w-5 shrink-0 mt-0.5 text-red-500" />
                <span>{error}</span>
              </div>
            ) : null}

            {view === "login" ? (
              <form onSubmit={handleLoginSubmit} className="space-y-4">
                <div>
                  <label
                    htmlFor="login-identifier"
                    className="block text-sm font-medium text-slate-700 mb-1.5"
                  >
                    ไอดีเข้าใช้งาน (ID) หรือ อีเมล
                  </label>
                  <div className="relative">
                    <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      id="login-identifier"
                      type="text"
                      required
                      autoComplete="username"
                      autoCapitalize="none"
                      autoCorrect="off"
                      spellCheck={false}
                      value={identifier}
                      onChange={(e) => setIdentifier(e.target.value)}
                      placeholder="เช่น ton, 01 หรืออีเมล"
                      disabled={!isSupabaseConfigured || loading}
                      className="w-full rounded-xl border border-slate-300 bg-white py-3 pl-10 pr-4 text-sm text-slate-900 placeholder:text-slate-400 focus:border-orange-500 focus:outline-none focus:ring-4 focus:ring-orange-500/15 disabled:bg-slate-100 disabled:text-slate-400 transition"
                    />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label
                      htmlFor="password"
                      className="block text-sm font-medium text-slate-700"
                    >
                      รหัสผ่าน
                    </label>
                    {isSupabaseConfigured ? (
                      <button
                        type="button"
                        onClick={() => {
                          setView("forgot");
                          setError(null);
                          setInfoMessage(null);
                        }}
                        className="text-xs font-medium text-orange-600 hover:text-orange-700 cursor-pointer"
                      >
                        ลืมรหัสผ่าน?
                      </button>
                    ) : null}
                  </div>
                  <div className="relative">
                    <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      id="password"
                      type={showPassword ? "text" : "password"}
                      required
                      autoComplete="current-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      disabled={!isSupabaseConfigured || loading}
                      className="w-full rounded-xl border border-slate-300 bg-white py-3 pl-10 pr-11 text-sm text-slate-900 placeholder:text-slate-400 focus:border-orange-500 focus:outline-none focus:ring-4 focus:ring-orange-500/15 disabled:bg-slate-100 disabled:text-slate-400 transition"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? "ซ่อนรหัสผ่าน" : "แสดงรหัสผ่าน"}
                      className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
                    >
                      {showPassword ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={!isSupabaseConfigured || loading}
                  className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl bg-orange-600 px-4 py-3 text-sm font-semibold text-white shadow-md shadow-orange-600/20 hover:bg-orange-700 focus:outline-none focus:ring-4 focus:ring-orange-500/30 disabled:cursor-not-allowed disabled:opacity-50 active:scale-[0.99] transition cursor-pointer"
                >
                  {loading ? "กำลังตรวจสอบสิทธิ์..." : "เข้าสู่ระบบ"}
                  <ArrowRight className="h-4 w-4" />
                </button>

                {isSupabaseConfigured ? (
                  <div className="pt-3 border-t border-slate-100 text-center">
                    <button
                      type="button"
                      onClick={() => {
                        setView("register");
                        setError(null);
                        setInfoMessage(null);
                      }}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-orange-600 cursor-pointer"
                    >
                      <UserPlus className="h-3.5 w-3.5" />
                      ยังไม่มีบัญชี? สมัครบัญชีพนักงานใหม่ (รออนุมัติ)
                    </button>
                  </div>
                ) : null}
              </form>
            ) : view === "register" ? (
              <form onSubmit={handleRegisterSubmit} className="space-y-4">
                <div>
                  <label
                    htmlFor="reg-name"
                    className="block text-sm font-medium text-slate-700 mb-1.5"
                  >
                    ชื่อ-นามสกุล (หรือชื่อเล่นช่าง)
                  </label>
                  <div className="relative">
                    <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      id="reg-name"
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="เช่น ช่างต้น"
                      disabled={loading}
                      className="w-full rounded-xl border border-slate-300 bg-white py-3 pl-10 pr-4 text-sm text-slate-900 placeholder:text-slate-400 focus:border-orange-500 focus:outline-none focus:ring-4 focus:ring-orange-500/15"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="reg-identifier"
                    className="block text-sm font-medium text-slate-700 mb-1.5"
                  >
                    ตั้งไอดีเข้าใช้งาน (ID)
                  </label>
                  <div className="relative">
                    <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      id="reg-identifier"
                      type="text"
                      required
                      autoComplete="username"
                      autoCapitalize="none"
                      autoCorrect="off"
                      spellCheck={false}
                      value={identifier}
                      onChange={(e) => setIdentifier(e.target.value)}
                      placeholder="เช่น ton หรือ 01 (ภาษาอังกฤษ/ตัวเลข ไม่มีเว้นวรรค)"
                      disabled={loading}
                      className="w-full rounded-xl border border-slate-300 bg-white py-3 pl-10 pr-4 text-sm text-slate-900 placeholder:text-slate-400 focus:border-orange-500 focus:outline-none focus:ring-4 focus:ring-orange-500/15"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="reg-password"
                    className="block text-sm font-medium text-slate-700 mb-1.5"
                  >
                    ตั้งรหัสผ่าน (อย่างน้อย {MIN_PASSWORD_LENGTH} ตัว)
                  </label>
                  <div className="relative">
                    <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      id="reg-password"
                      type={showPassword ? "text" : "password"}
                      required
                      minLength={MIN_PASSWORD_LENGTH}
                      autoComplete="new-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="เช่น 123456 หรือตัวเลขที่จำง่าย"
                      disabled={loading}
                      className="w-full rounded-xl border border-slate-300 bg-white py-3 pl-10 pr-11 text-sm text-slate-900 placeholder:text-slate-400 focus:border-orange-500 focus:outline-none focus:ring-4 focus:ring-orange-500/15"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? "ซ่อนรหัสผ่าน" : "แสดงรหัสผ่าน"}
                      className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
                    >
                      {showPassword ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="reg-confirm-password"
                    className="block text-sm font-medium text-slate-700 mb-1.5"
                  >
                    ยืนยันรหัสผ่าน
                  </label>
                  <div className="relative">
                    <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      id="reg-confirm-password"
                      type={showPassword ? "text" : "password"}
                      required
                      minLength={MIN_PASSWORD_LENGTH}
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="กรอกรหัสผ่านอีกครั้ง"
                      disabled={loading}
                      className="w-full rounded-xl border border-slate-300 bg-white py-3 pl-10 pr-4 text-sm text-slate-900 placeholder:text-slate-400 focus:border-orange-500 focus:outline-none focus:ring-4 focus:ring-orange-500/15"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-3 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
                >
                  <UserPlus className="h-4 w-4" />
                  {loading ? "กำลังส่งคำขอสมัคร..." : "ส่งคำขอสมัครสมาชิก"}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setView("login");
                    setError(null);
                    setInfoMessage(null);
                  }}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900 cursor-pointer"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  กลับไปหน้าเข้าสู่ระบบ
                </button>
              </form>
            ) : (
              <form onSubmit={handleForgotSubmit} className="space-y-4">
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900 leading-relaxed">
                  <p className="font-bold">สำหรับช่าง / พนักงานที่ใช้ไอดี (ID):</p>
                  <p className="mt-0.5">
                    หากลืมรหัสผ่าน ให้แจ้งเจ้าของอู่ตั้งรหัสผ่านใหม่ให้ได้ทันทีในหน้า{" "}
                    <strong>ตั้งค่าระบบ / ผู้ใช้</strong> (ไม่ต้องใช้อีเมล)
                  </p>
                </div>

                <div>
                  <label
                    htmlFor="reset-email"
                    className="block text-sm font-medium text-slate-700 mb-1.5"
                  >
                    อีเมลผู้ใช้งาน (เฉพาะบัญชีที่ใช้อีเมล)
                  </label>
                  <div className="relative">
                    <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      id="reset-email"
                      type="email"
                      required
                      value={resetEmail}
                      onChange={(e) => setResetEmail(e.target.value)}
                      placeholder="owner@pservice-garage.com"
                      disabled={loading}
                      className="w-full rounded-xl border border-slate-300 bg-white py-3 pl-10 pr-4 text-sm text-slate-900 placeholder:text-slate-400 focus:border-orange-500 focus:outline-none focus:ring-4 focus:ring-orange-500/15"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-3 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
                >
                  {loading ? "กำลังส่งลิงก์..." : "ส่งลิงก์ตั้งรหัสผ่านใหม่"}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setView("login");
                    setError(null);
                    setInfoMessage(null);
                  }}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900 cursor-pointer"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  กลับไปหน้าเข้าสู่ระบบ
                </button>
              </form>
            )}
          </div>
        </div>
      </section>
    </main>
  );
}
