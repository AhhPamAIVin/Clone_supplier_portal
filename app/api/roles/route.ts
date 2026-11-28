import { PERMISSION_LABELS } from "@/lib/catalog";
import { requireSession, run } from "@/lib/server";

export async function GET() {
  return run(async () => {
    const { db } = await requireSession();
    return { roles: db.roles, permissions: PERMISSION_LABELS };
  });
}
