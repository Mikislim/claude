import type { EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

// Link delle email (invito, recupero password): verifica il token e apre la sessione.
export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type") as EmailOtpType | null;
  const code = searchParams.get("code");
  const nextParam = searchParams.get("next") ?? "/";
  // Solo percorsi interni, mai redirect verso altri siti
  const next = nextParam.startsWith("/") && !nextParam.startsWith("//") ? nextParam : "/";

  const supabase = await createClient();
  let ok = false;
  if (tokenHash && type) {
    ok = !(await supabase.auth.verifyOtp({ type, token_hash: tokenHash })).error;
  } else if (code) {
    ok = !(await supabase.auth.exchangeCodeForSession(code)).error;
  }

  const url = request.nextUrl.clone();
  url.search = "";
  url.pathname = ok ? next : "/login";
  // Senza token nell'indirizzo può essere un link standard di Supabase con l'accesso
  // dopo "#": il browser lo conserva nel redirect e lo gestisce HashSession.
  if (!ok && (tokenHash || code)) url.searchParams.set("e", "link");
  return NextResponse.redirect(url);
}
