import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { getSupabaseConfig } from "@/lib/supabase/config";

const PUBLIC_AUTH_PATHS = [
  "/login",
  "/auth/callback",
  "/reset-password",
  "/api/auth/register",
];

function isPublicAuthPath(pathname: string): boolean {
  return PUBLIC_AUTH_PATHS.some(
    (path) => pathname === path || pathname.startsWith(`${path}/`)
  );
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const { url, publishableKey, isConfigured } = getSupabaseConfig();

  // หากยังไม่ได้ตั้งค่า Supabase ให้เข้าถึงได้เฉพาะหน้า /login เพื่อแสดงคู่มือเชื่อมต่อ
  if (!isConfigured) {
    if (pathname !== "/login") {
      const loginUrl = request.nextUrl.clone();
      loginUrl.pathname = "/login";
      return NextResponse.redirect(loginUrl);
    }
    return NextResponse.next({ request });
  }

  let supabaseResponse = NextResponse.next({
    request,
  });

  const supabase = createServerClient(url, publishableKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) =>
          request.cookies.set(name, value)
        );
        supabaseResponse = NextResponse.next({
          request,
        });
        cookiesToSet.forEach(({ name, value, options }) =>
          supabaseResponse.cookies.set(name, value, options)
        );
      },
    },
  });

  // ตรวจสอบ session จริงกับ Supabase Auth Server ทุกคำขอ (ปลอดภัยกว่า getSession)
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const isPublic = isPublicAuthPath(pathname);

  if (!user && !isPublic) {
    // สำหรับ API route ให้คืน 401 JSON แทนการ redirect HTML
    if (pathname.startsWith("/api/")) {
      return NextResponse.json(
        { ok: false, error: "กรุณาเข้าสู่ระบบก่อนใช้งาน" },
        { status: 401 }
      );
    }
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/login";
    return NextResponse.redirect(loginUrl);
  }

  if (
    user &&
    pathname === "/login" &&
    request.nextUrl.searchParams.get("unauthorized") !== "1"
  ) {
    const homeUrl = request.nextUrl.clone();
    homeUrl.pathname = "/";
    return NextResponse.redirect(homeUrl);
  }

  return supabaseResponse;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
