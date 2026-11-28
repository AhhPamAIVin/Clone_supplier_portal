import { permissionsOf, requireSession, run, toPublic } from "@/lib/server";

export async function GET() {
  return run(async () => {
    const { user, db } = await requireSession();
    return {
      user: toPublic(user),
      permissions: permissionsOf(db, user),
      vendor: db.vendors.find((v) => v.code === user.vendorCode) ?? null,
      company: db.companies.find((c) => c.code === user.companyCode) ?? null,
    };
  });
}
