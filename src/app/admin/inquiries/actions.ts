"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/admin-auth";
import { db } from "@/lib/supabase";

export async function updateInquiry(form: FormData) {
  await requireAdmin();
  const id = String(form.get("id") ?? "");
  const status = String(form.get("status") ?? "");
  if (!/^[0-9a-f-]{36}$/.test(id) || !["new", "replied", "closed"].includes(status)) redirect("/admin/inquiries?m=" + encodeURIComponent("更新できませんでした"));
  const admin_note = String(form.get("admin_note") ?? "").trim().slice(0, 2000) || null;
  const { error } = await db().from("tag_inquiries").update({ status, admin_note }).eq("id", id);
  revalidatePath("/admin/inquiries");
  redirect("/admin/inquiries?m=" + encodeURIComponent(error ? `更新できませんでした：${error.message}` : "更新しました"));
}
