import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { env } from "./env";

const COOKIE = "tag_admin";
const TTL_SEC = 60 * 60 * 12;

function sign(payload: string) {
  return createHmac("sha256", `tag-admin:${env.adminPassword()}`).update(payload).digest("base64url");
}

function safeEqual(a: string, b: string) {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

export function checkPassword(input: string) {
  return safeEqual(sign(`pw:${input}`), sign(`pw:${env.adminPassword()}`));
}

export async function issueSession() {
  const exp = Math.floor(Date.now() / 1000) + TTL_SEC;
  const value = `${exp}.${sign(String(exp))}`;
  (await cookies()).set(COOKIE, value, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: TTL_SEC,
  });
}

export async function clearSession() {
  (await cookies()).delete(COOKIE);
}

export async function isAdmin() {
  const v = (await cookies()).get(COOKIE)?.value;
  if (!v) return false;
  const [exp, sig] = v.split(".");
  if (!exp || !sig || Number(exp) < Date.now() / 1000) return false;
  return safeEqual(sig, sign(exp));
}

/** 管理ページ・管理アクションの先頭で呼ぶ */
export async function requireAdmin() {
  if (!(await isAdmin())) redirect("/admin/login");
}
