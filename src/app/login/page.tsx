import { getSupabaseConfig } from "@/lib/supabase/config";
import { LoginForm } from "@/components/LoginForm";

interface LoginPageProps {
  searchParams: Promise<{ unauthorized?: string; error?: string }>;
}

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const { isConfigured } = getSupabaseConfig();
  const params = await searchParams;
  const isUnauthorized = params.unauthorized === "1";
  const hasCallbackError = params.error === "auth_callback_failed";

  return (
    <LoginForm
      isSupabaseConfigured={isConfigured}
      initialUnauthorized={isUnauthorized}
      initialCallbackError={hasCallbackError}
    />
  );
}
