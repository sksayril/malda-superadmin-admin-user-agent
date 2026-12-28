"use client";

import React from "react";
import { ChevronLeft, ChevronRight, RotateCcw, Search } from "lucide-react";
import { cn } from "@/lib/utils";

export interface ColumnDef<TData, _TValue = unknown> {
  id?: string;
  header: string | (() => React.ReactNode);
  accessorKey?: keyof TData & string;
  cell?: (ctx: { row: { original: TData } }) => React.ReactNode;
}

export interface FilterTab {
  key: string;
  label: string;
  count?: number;
}

export interface SelectFilter {
  key: string;
  label: string;
  value: string;
  onChange: (val: string) => void;
  options: Array<{ label: string; value: string }>;
}

interface DataTableProps<TData> {
  data: TData[];
  columns: ColumnDef<TData, unknown>[];
  loading?: boolean;
  searchValue?: string;
  onSearchChange?: (val: string) => void;
  searchPlaceholder?: string;
  tabs?: FilterTab[];
  activeTab?: string;
  onTabChange?: (key: string) => void;
  selectFilters?: SelectFilter[];
  onResetFilters?: () => void;
  page?: number;
  limit?: number;
  total?: number;
  onPageChange?: (page: number) => void;
  onLimitChange?: (limit: number) => void;
  emptyTitle?: string;
  emptySubtitle?: string;
}

export function DataTable<TData>({
  data,
  columns,
  loading = false,
  searchValue = "",
  onSearchChange,
  searchPlaceholder = "Search...",
  tabs,
  activeTab,
  onTabChange,
  selectFilters,
  onResetFilters,
  page = 1,
  limit = 10,
  total = data.length,
  onPageChange,
  onLimitChange,
  emptyTitle = "No records found",
  emptySubtitle = "Try adjusting your search or filter criteria.",
}: DataTableProps<TData>) {
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const startIdx = total === 0 ? 0 : (page - 1) * limit + 1;
  const endIdx = Math.min(total, page * limit);

  return (
    <div className="rounded-2xl border border-slate-200/80 bg-white shadow-sm overflow-hidden">
      {/* Status Tabs */}
      {tabs && tabs.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 px-5 pt-4 pb-3 bg-slate-50/40">
          {tabs.map((tab) => {
            const isActive = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                onClick={() => onTabChange?.(tab.key)}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition",
                  isActive
                    ? "bg-[#2563EB] text-white shadow-sm"
                    : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-50"
                )}
              >
                <span>{tab.label}</span>
                {typeof tab.count === "number" && (
                  <span
                    className={cn(
                      "rounded-full px-1.5 py-0.5 text-[11px]",
                      isActive ? "bg-white/20 text-white" : "bg-slate-100 text-slate-600"
                    )}
                  >
                    {tab.count.toLocaleString("en-IN")}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}

      {/* Search & Dropdown Filters */}
      {(onSearchChange || (selectFilters && selectFilters.length > 0) || onResetFilters) && (
        <div className="flex flex-wrap items-center gap-3 px-5 py-3.5 border-b border-slate-100">
          {onSearchChange && (
            <div className="relative flex-1 min-w-[220px]">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={searchValue}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder={searchPlaceholder}
                className="w-full rounded-xl border border-slate-200 bg-slate-50/60 pl-9 pr-3 py-2 text-sm text-slate-800 placeholder:text-slate-400 focus:border-[#2563EB] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]/15"
              />
            </div>
          )}

          {selectFilters?.map((sf) => (
            <select
              key={sf.key}
              value={sf.value}
              onChange={(e) => sf.onChange(e.target.value)}
              aria-label={sf.label}
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/15"
            >
              <option value="">{sf.label}</option>
              {sf.options.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          ))}

          {onResetFilters && (
            <button
              type="button"
              onClick={onResetFilters}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 transition"
            >
              <RotateCcw className="h-3.5 w-3.5 text-[#2563EB]" />
              Reset
            </button>
          )}
        </div>
      )}

      {/* Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-slate-100 bg-slate-50/70">
              {columns.map((col, idx) => (
                <th
                  key={col.id || col.accessorKey || idx}
                  className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-slate-500 whitespace-nowrap"
                >
                  {typeof col.header === "function" ? col.header() : col.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-sm">
            {loading ? (
              Array.from({ length: 5 }).map((_, i) => (
                <tr key={i} className="animate-pulse">
                  {columns.map((__, cIdx) => (
                    <td key={cIdx} className="px-4 py-3.5">
                      <div className="h-4 bg-slate-100 rounded w-3/4" />
                    </td>
                  ))}
                </tr>
              ))
            ) : data.length === 0 ? (
              <tr>
                <td colSpan={columns.length} className="px-4 py-12 text-center">
                  <p className="text-sm font-semibold text-slate-700">{emptyTitle}</p>
                  <p className="text-xs text-slate-400 mt-1">{emptySubtitle}</p>
                </td>
              </tr>
            ) : (
              data.map((item, rIdx) => (
                <tr key={rIdx} className="hover:bg-blue-50/30 transition-colors">
                  {columns.map((col, cIdx) => (
                    <td key={col.id || col.accessorKey || cIdx} className="px-4 py-3 text-slate-700 align-middle">
                      {col.cell
                        ? col.cell({ row: { original: item } })
                        : col.accessorKey
                          ? String((item as Record<string, unknown>)[col.accessorKey] ?? "—")
                          : "—"}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination */}
      {onPageChange && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 px-5 py-3 bg-slate-50/40 text-xs text-slate-500">
          <div>
            Showing <span className="font-semibold text-slate-800">{startIdx}</span> to{" "}
            <span className="font-semibold text-slate-800">{endIdx}</span> of{" "}
            <span className="font-semibold text-slate-800">{total.toLocaleString("en-IN")}</span> entries
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => onPageChange(page - 1)}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 disabled:opacity-40 hover:bg-slate-50"
              aria-label="Previous page"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="px-2 font-semibold text-slate-700">
              Page {page} of {totalPages}
            </span>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => onPageChange(page + 1)}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 disabled:opacity-40 hover:bg-slate-50"
              aria-label="Next page"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
            {onLimitChange && (
              <select
                value={limit}
                onChange={(e) => onLimitChange(Number(e.target.value))}
                aria-label="Rows per page"
                className="ml-2 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs text-slate-700"
              >
                {[10, 20, 50].map((sz) => (
                  <option key={sz} value={sz}>
                    {sz} / page
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
