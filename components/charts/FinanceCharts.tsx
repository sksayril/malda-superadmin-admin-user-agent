"use client";

import React from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

export function TrendBarChart({
  data,
  dataKeyPrimary = "collection",
  dataKeySecondary = "disbursement",
  labelPrimary = "Collection",
  labelSecondary = "Disbursement",
}: {
  data: Array<Record<string, string | number>>;
  dataKeyPrimary?: string;
  dataKeySecondary?: string;
  labelPrimary?: string;
  labelSecondary?: string;
}) {
  return (
    <div className="h-64 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 10, right: 12, left: 0, bottom: 0 }} barGap={8}>
          <defs>
            <linearGradient id="bpBarBlue" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#2563EB" stopOpacity={1} />
              <stop offset="100%" stopColor="#60A5FA" stopOpacity={0.85} />
            </linearGradient>
            <linearGradient id="bpBarGreen" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#10B981" stopOpacity={1} />
              <stop offset="100%" stopColor="#34D399" stopOpacity={0.85} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
          <XAxis dataKey="label" tick={{ fontSize: 11, fill: "#64748B" }} axisLine={false} tickLine={false} />
          <YAxis
            tick={{ fontSize: 11, fill: "#64748B" }}
            axisLine={false}
            tickLine={false}
            tickFormatter={(v) => `₹${Number(v).toLocaleString("en-IN")}`}
          />
          <Tooltip
            cursor={{ fill: "#F1F5F9", radius: 8 }}
            formatter={(value) => `₹${Number(value || 0).toLocaleString("en-IN")}`}
            contentStyle={{
              borderRadius: "12px",
              border: "1px solid #E2E8F0",
              boxShadow: "0 10px 15px -3px rgb(0 0 0 / 0.1)",
              fontSize: "12px",
            }}
          />
          <Legend wrapperStyle={{ fontSize: "12px", paddingTop: "8px" }} />
          <Bar
            dataKey={dataKeyPrimary}
            name={labelPrimary}
            fill="url(#bpBarBlue)"
            radius={[8, 8, 0, 0]}
            maxBarSize={44}
            isAnimationActive={true}
            animationDuration={900}
            animationEasing="ease-out"
          />
          {dataKeySecondary && (
            <Bar
              dataKey={dataKeySecondary}
              name={labelSecondary}
              fill="url(#bpBarGreen)"
              radius={[8, 8, 0, 0]}
              maxBarSize={44}
              isAnimationActive={true}
              animationDuration={1100}
              animationEasing="ease-out"
            />
          )}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function TrendAreaChart({
  data,
  dataKeyPrimary = "collection",
  dataKeySecondary = "disbursement",
  labelPrimary = "Collection",
  labelSecondary = "Disbursement",
}: {
  data: Array<Record<string, string | number>>;
  dataKeyPrimary?: string;
  dataKeySecondary?: string;
  labelPrimary?: string;
  labelSecondary?: string;
}) {
  return (
    <div className="h-64 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
          <defs>
            <linearGradient id="bpBlue" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#2563EB" stopOpacity={0.25} />
              <stop offset="95%" stopColor="#2563EB" stopOpacity={0} />
            </linearGradient>
            <linearGradient id="bpGreen" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#10B981" stopOpacity={0.2} />
              <stop offset="95%" stopColor="#10B981" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
          <XAxis dataKey="label" tick={{ fontSize: 11, fill: "#64748B" }} axisLine={false} tickLine={false} />
          <YAxis tick={{ fontSize: 11, fill: "#64748B" }} axisLine={false} tickLine={false} />
          <Tooltip
            contentStyle={{
              borderRadius: "12px",
              border: "1px solid #E2E8F0",
              boxShadow: "0 10px 15px -3px rgb(0 0 0 / 0.1)",
              fontSize: "12px",
            }}
          />
          <Area
            type="monotone"
            dataKey={dataKeyPrimary}
            name={labelPrimary}
            stroke="#2563EB"
            strokeWidth={2.5}
            fill="url(#bpBlue)"
          />
          {dataKeySecondary && (
            <Area
              type="monotone"
              dataKey={dataKeySecondary}
              name={labelSecondary}
              stroke="#10B981"
              strokeWidth={2.5}
              fill="url(#bpGreen)"
            />
          )}
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

export function PortfolioDonutChart({
  data,
  centerValue,
  centerLabel,
}: {
  data: Array<{ name: string; value: number; color: string }>;
  centerValue: string | number;
  centerLabel: string;
}) {
  const safeData = data.some((d) => d.value > 0) ? data : [{ name: "No Data", value: 1, color: "#E2E8F0" }];

  return (
    <div className="flex flex-col sm:flex-row items-center gap-4">
      <div className="relative h-48 w-48 shrink-0">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={safeData}
              dataKey="value"
              nameKey="name"
              cx="50%"
              cy="50%"
              innerRadius={52}
              outerRadius={76}
              paddingAngle={3}
            >
              {safeData.map((entry, idx) => (
                <Cell key={idx} fill={entry.color} />
              ))}
            </Pie>
            <Tooltip />
          </PieChart>
        </ResponsiveContainer>
        <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
          <span className="text-lg font-bold text-slate-900">{centerValue}</span>
          <span className="text-[11px] text-slate-500">{centerLabel}</span>
        </div>
      </div>
      <div className="flex-1 space-y-2 w-full">
        {data.map((item) => (
          <div key={item.name} className="flex items-center justify-between text-xs">
            <div className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: item.color }} />
              <span className="text-slate-600 font-medium">{item.name}</span>
            </div>
            <span className="font-semibold text-slate-900">{item.value.toLocaleString("en-IN")}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function SimpleBarChart({
  data,
  dataKey = "amount",
  color = "#2563EB",
}: {
  data: Array<Record<string, string | number>>;
  dataKey?: string;
  color?: string;
}) {
  return (
    <div className="h-60 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
          <XAxis dataKey="label" tick={{ fontSize: 11, fill: "#64748B" }} axisLine={false} tickLine={false} />
          <YAxis tick={{ fontSize: 11, fill: "#64748B" }} axisLine={false} tickLine={false} />
          <Tooltip />
          <Bar dataKey={dataKey} fill={color} radius={[6, 6, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
