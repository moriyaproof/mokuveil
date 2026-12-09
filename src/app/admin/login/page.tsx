import { redirect } from "next/navigation";
import { checkPassword, issueSession } from "@/lib/admin-auth";

async function login(formData: FormData) {
  "use server";
  const pw = String(formData.get("password") ?? "");
  if (!checkPassword(pw)) {
    await new Promise((r) => setTimeout(r, 1500)); // 総当たり対策（遅延）
    redirect("/admin/login?e=1");
  }
  await issueSession();
  redirect("/admin");
}

export default async function Login({ searchParams }: { searchParams: Promise<{ e?: string }> }) {
  const { e } = await searchParams;
  return (
    <form action={login} className="card" style={{ maxWidth: 380, margin: "48px auto" }}>
      <h1>管理画面</h1>
      <div className="field">
        <label htmlFor="pw">パスワード</label>
        <input id="pw" name="password" type="password" autoComplete="current-password" required />
      </div>
      {e && <p className="error">パスワードが違います</p>}
      <button className="btn block">ログイン</button>
    </form>
  );
}
