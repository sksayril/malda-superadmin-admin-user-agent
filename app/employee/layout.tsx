import React, { Suspense } from "react";
import { EmployeeShell } from "@/components/layout/EmployeeShell";

export default function EmployeeLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#F5F8FF]" />}>
      <EmployeeShell>{children}</EmployeeShell>
    </Suspense>
  );
}
