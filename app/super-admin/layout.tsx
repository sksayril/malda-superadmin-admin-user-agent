import React from "react";
import { AppShell } from "@/components/layout/AppShell";

export default function SuperAdminLayout({ children }: { children: React.ReactNode }) {
  return <AppShell panelType="SUPER_ADMIN">{children}</AppShell>;
}
