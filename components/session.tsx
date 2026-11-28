"use client";

import { createContext, useContext, useMemo } from "react";
import type { PublicUser } from "@/lib/types";

export interface CompanyRef {
  code: string;
  shortName: string;
  sector: string;
  isHolding: boolean;
}

export interface SessionInfo {
  user: PublicUser;
  permissions: string[];
  vendorName?: string;
  /** Công ty thành viên mà NCC của user đang cung cấp. */
  vendorCompanies: string[];
  /** Ngành hàng của NCC (để đánh dấu buyer phụ trách đúng khi tạo yêu cầu). */
  vendorCategory?: string;
  companyName?: string;
  companies: CompanyRef[];
  storage: string;
  /** Số yêu cầu hỗ trợ đang chờ (chỉ tính cho IT Support). */
  openTickets: number;
}

type SessionValue = SessionInfo & {
  can: (permission: string) => boolean;
  companyLabel: (code?: string) => string;
};

const Ctx = createContext<SessionValue | null>(null);

export function SessionProvider({ value, children }: { value: SessionInfo; children: React.ReactNode }) {
  const memo = useMemo(
    () => ({
      ...value,
      can: (p: string) => value.permissions.includes(p),
      companyLabel: (code?: string) => value.companies.find((c) => c.code === code)?.shortName ?? code ?? "—",
    }),
    [value],
  );
  return <Ctx.Provider value={memo}>{children}</Ctx.Provider>;
}

export function useSession(): SessionValue {
  const s = useContext(Ctx);
  if (!s) throw new Error("useSession must be used inside SessionProvider");
  return s;
}
