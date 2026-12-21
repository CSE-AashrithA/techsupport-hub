import type { SVGProps } from "react";
import { label, type AssetCondition, type AssetKind } from "../types";

// shared by the assets list and the device page so devices look the same everywhere

const iconProps: SVGProps<SVGSVGElement> = {
  width: 22,
  height: 22,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.7,
  strokeLinecap: "round",
  strokeLinejoin: "round",
  "aria-hidden": true,
};

const PATHS: Record<AssetKind, string[]> = {
  laptop: ["M5 6a1 1 0 0 1 1-1h12a1 1 0 0 1 1 1v9H5z", "M2.5 18.5h19l-1.5-3.5h-16z"],
  desktop: ["M4 5h16a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z", "M9 20h6M12 16v4"],
  monitor: ["M3 5h18v11H3z", "M8 20h8M12 16v4"],
  phone: ["M8 3h8a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1z", "M11 18h2"],
  tablet: ["M6 3h12a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1z", "M11 18h2"],
  accessory: ["M4 9h16a1 1 0 0 1 1 1v5a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-5a1 1 0 0 1 1-1z", "M7 12.5h.01M10 12.5h.01M13 12.5h.01M16 12.5h1"],
  software: ["M4 5h16v14H4z", "M4 9h16", "m9 13-2 1.5L9 16M15 13l2 1.5-2 1.5"],
};

export function AssetIcon({ kind, className = "" }: { kind: AssetKind; className?: string }) {
  return (
    <svg {...iconProps} className={className}>
      {PATHS[kind].map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  );
}

const conditionStyle: Record<AssetCondition, string> = {
  new: "border-emerald-400/40 text-emerald-200",
  good: "border-sky-400/40 text-sky-200",
  fair: "border-amber-300/40 text-amber-200",
  broken: "border-urgent/50 text-urgent",
  retired: "border-white/15 text-mist",
};

export function ConditionBadge({ condition }: { condition: AssetCondition }) {
  return (
    <span className={`eyebrow rounded-full border px-2.5 py-1 text-[10px] whitespace-nowrap ${conditionStyle[condition]}`}>
      {label(condition)}
    </span>
  );
}

// "laptop" -> "Laptops", for the filter chips
export function kindPlural(kind: AssetKind) {
  return kind === "software" ? "Software" : kind === "accessory" ? "Accessories" : `${label(kind)}s`;
}
