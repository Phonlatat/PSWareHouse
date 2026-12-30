import { createBrowserClient } from "@supabase/ssr";
import { getSupabaseConfig } from "./config";

export function createClient() {
  const { url, publishableKey, isConfigured } = getSupabaseConfig();
  if (!isConfigured) {
    throw new Error("Supabase ยังไม่ได้ตั้งค่าในไฟล์ .env.local");
  }
  return createBrowserClient(url, publishableKey);
}
