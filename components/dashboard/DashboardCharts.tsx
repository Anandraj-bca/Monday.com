"use client";

import React, { useState } from "react";
import type { BreakdownSlice, DueDateBucket, OwnerWorkloadItem } from "@/lib/services/dashboard-service";

export function StatusPieChart({ slices }: { slices: BreakdownSlice[] }) {
  const [hoveredKey, setHoveredKey] = useState<string | null>(null);
  const total = slices.reduce((acc, s) => acc + s.count, 0);

  if (total === 0) {
    return (
      <div className="flex h-56 items-center justify-center text-xs text-[#9699a6]">
        No tasks available for chart calculation.
      </div>
    );
  }

  const size = 210;
  const cx = size / 2;
  const cy = size / 2;
  const radius = 88;

  const paths = slices.reduce<
    Array<BreakdownSlice & { isFullCircle: boolean; d: string; endAngle: number }>
  >((acc, slice) => {
    const startAngle = acc.length === 0 ? -Math.PI / 2 : acc[acc.length - 1].endAngle;
    const angle = (slice.count / total) * Math.PI * 2;
    const endAngle = startAngle + angle;

    if (slices.length === 1) {
      return [...acc, { ...slice, isFullCircle: true, d: "", endAngle }];
    }

    const x1 = cx + radius * Math.cos(startAngle);
    const y1 = cy + radius * Math.sin(startAngle);
    const x2 = cx + radius * Math.cos(endAngle);
    const y2 = cy + radius * Math.sin(endAngle);
    const largeArc = angle > Math.PI ? 1 : 0;

    return [
      ...acc,
      {
        ...slice,
        isFullCircle: false,
        d: `M ${cx} ${cy} L ${x1} ${y1} A ${radius} ${radius} 0 ${largeArc} 1 ${x2} ${y2} Z`,
        endAngle,
      },
    ];
  }, []);

  return (
    <div className="flex flex-col sm:flex-row items-center justify-between gap-5 py-2">
      <div className="relative flex items-center justify-center shrink-0">
        <svg
          width={size}
          height={size}
          viewBox={`0 0 ${size} ${size}`}
          className="overflow-visible"
        >
          {paths.map((seg) => {
            const active = hoveredKey === seg.key;
            return seg.isFullCircle ? (
              <circle
                key={seg.key}
                cx={cx}
                cy={cy}
                r={radius}
                fill={seg.color}
                onMouseEnter={() => setHoveredKey(seg.key)}
                onMouseLeave={() => setHoveredKey(null)}
                className="transition-transform cursor-pointer"
              />
            ) : (
              <path
                key={seg.key}
                d={seg.d}
                fill={seg.color}
                stroke="#ffffff"
                strokeWidth={1.5}
                onMouseEnter={() => setHoveredKey(seg.key)}
                onMouseLeave={() => setHoveredKey(null)}
                style={{
                  transform: active ? "scale(1.03)" : "scale(1)",
                  transformOrigin: `${cx}px ${cy}px`,
                }}
                className="transition-transform cursor-pointer"
              />
            );
          })}
        </svg>
      </div>

      <div className="flex-1 space-y-2.5 w-full min-w-[160px]">
        {slices.map((slice) => (
          <div
            key={slice.key}
            onMouseEnter={() => setHoveredKey(slice.key)}
            onMouseLeave={() => setHoveredKey(null)}
            className={`flex items-center justify-between rounded px-2 py-1 text-xs transition-colors ${
              hoveredKey === slice.key ? "bg-[#f5f6f8]" : ""
            }`}
          >
            <div className="flex items-center gap-2 min-w-0">
              <span
                className="h-2.5 w-2.5 rounded-full shrink-0"
                style={{ backgroundColor: slice.color }}
              />
              <span className="truncate text-[#323338] font-medium">
                {slice.label}:
              </span>
            </div>
            <span className="font-semibold text-[#323338] tabular-nums ml-2">
              {slice.percentage}%
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function OwnerBarChart({ owners }: { owners: OwnerWorkloadItem[] }) {
  if (owners.length === 0) {
    return (
      <div className="flex h-56 items-center justify-center text-xs text-[#9699a6]">
        No owner assignments to chart yet.
      </div>
    );
  }

  const maxCount = Math.max(...owners.map((o) => o.total), 1);
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((r) =>
    Number((maxCount * r).toFixed(2)),
  );

  return (
    <div className="pt-4 pb-2">
      <div className="flex items-end gap-3 h-52">
        {/* Y-Axis Labels */}
        <div className="flex h-full flex-col-reverse justify-between text-[10.5px] text-[#676879] pr-1 pb-6 tabular-nums">
          {ticks.map((tick, idx) => (
            <span key={idx}>{tick}</span>
          ))}
        </div>

        {/* Plot Area */}
        <div className="relative flex-1 h-full flex flex-col">
          <div className="relative flex-1 border-b border-[#e6e9ef] flex items-end justify-around gap-3 px-4">
            {/* Horizontal grid lines */}
            {ticks.slice(1).map((_, idx) => (
              <div
                key={idx}
                className="pointer-events-none absolute left-0 right-0 border-t border-dashed border-[#e6e9ef]"
                style={{ bottom: `${((idx + 1) / (ticks.length - 1)) * 100}%` }}
              />
            ))}

            {owners.slice(0, 6).map((owner) => {
              const heightPct = (owner.total / maxCount) * 100;
              return (
                <div
                  key={owner.ownerId}
                  className="relative z-10 flex h-full flex-1 max-w-[78px] flex-col items-center justify-end"
                >
                  <span className="mb-1 text-xs font-semibold text-[#323338] tabular-nums">
                    {owner.total}
                  </span>
                  <div
                    className="w-full rounded-t-[4px] bg-[#3b82f6] hover:bg-[#0073ea] transition-all"
                    style={{ height: `${Math.max(heightPct, 4)}%` }}
                    title={`${owner.ownerName}: ${owner.total} task(s)`}
                  />
                </div>
              );
            })}
          </div>

          {/* X-Axis Owner Names */}
          <div className="flex items-center justify-around gap-3 px-4 pt-2 h-6">
            {owners.slice(0, 6).map((owner) => (
              <span
                key={owner.ownerId}
                className="flex-1 max-w-[78px] truncate text-center text-[11px] text-[#676879]"
                title={owner.ownerName}
              >
                {owner.ownerName.split(" ")[0]}
              </span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export function HorizontalDistributionBars({
  items,
}: {
  items: Array<{ key: string; label: string; count: number; color: string }>;
}) {
  const max = Math.max(...items.map((i) => i.count), 1);
  return (
    <div className="space-y-3 py-1">
      {items.map((item) => (
        <div key={item.key} className="space-y-1">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-[#323338]">{item.label}</span>
            <span className="font-semibold text-[#323338] tabular-nums">
              {item.count}
            </span>
          </div>
          <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#eceff8]">
            <div
              className="h-full rounded-full transition-all"
              style={{
                width: `${item.count > 0 ? Math.max((item.count / max) * 100, 6) : 0}%`,
                backgroundColor: item.color,
              }}
            />
          </div>
        </div>
      ))}
    </div>
  );
}

export function DueDateBarChart({ buckets }: { buckets: DueDateBucket[] }) {
  return <HorizontalDistributionBars items={buckets} />;
}
