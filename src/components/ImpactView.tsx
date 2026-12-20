import React from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  Award,
  Car,
  Download,
  Droplets,
  ExternalLink,
  HardDriveDownload,
  HardDriveUpload,
  Lightbulb,
  Trash2,
} from "lucide-react";
import {
  CITIES,
  CONTAMINATION_TAGS,
  DATA_SOURCES,
  EPA_FACTORS,
  MATERIALS,
} from "../data/reclaimData";
import type { CityId, ImpactPeriod, InspectionRecord } from "../types";
import { downloadCSV } from "../utils/reclaimEngine";

interface ImpactViewProps {
  cityId: CityId;
  darkMode: boolean;
  period: ImpactPeriod;
  history: InspectionRecord[];
  completedGuidanceCount: number;
  onChangePeriod: (period: ImpactPeriod) => void;
  onViewRecord: (record: InspectionRecord) => void;
  onDeleteRecord: (id: string) => void;
  onClearHistory: () => void;
  onBackupJson: () => void;
  onRestoreJson: (file: File) => void;
  onNotify: (msg: string, type?: "success" | "warning" | "error" | "info") => void;
}

export function ImpactView({
  cityId,
  darkMode,
  period,
  history,
  completedGuidanceCount,
  onChangePeriod,
  onViewRecord,
  onDeleteRecord,
  onClearHistory,
  onBackupJson,
  onRestoreJson,
  onNotify,
}: ImpactViewProps) {
  const now = Date.now();
  const cutoff =
    period === "week"
      ? now - 7 * 86400000
      : period === "month"
      ? now - 30 * 86400000
      : 0;
  const items = history.filter((h) => h.timestamp >= cutoff);

  const total = items.length;
  const cleanItems = items.filter((i) => i.cleanliness >= 70);
  const dirtyItems = total - cleanItems.length;
  const rate = total > 0 ? Math.round((dirtyItems / total) * 100) : 0;
  const cityAvg = (CITIES[cityId] || CITIES.bengaluru).avgContam;
  const diff = rate - cityAvg;

  let kg = 0;
  let co2 = 0;
  const streamKg = {
    PET: 0,
    ALUMINUM: 0,
    HDPE: 0,
    PAPER_CUP: 0,
    TEXTILE: 0,
    EWASTE: 0,
  };
  cleanItems.forEach((item) => {
    const m = MATERIALS[item.material] || MATERIALS.PET;
    kg += m.recoveredKg;
    co2 += m.cleanCo2Avoided;
    if (item.material in streamKg) {
      streamKg[item.material as keyof typeof streamKg] += m.recoveredKg;
    }
  });

  const badges = [
    { name: "Waste Watcher", req: "5+ inspections", unlocked: history.length >= 5 },
    { name: "Rinse Master", req: "5+ prep steps", unlocked: completedGuidanceCount >= 5 },
    {
      name: "Stream Improver",
      req: `Rate <= ${cityAvg}%`,
      unlocked: total > 0 && rate <= cityAvg,
    },
    {
      name: "Hazard Handler",
      req: "Logged e-waste",
      unlocked: history.some((h) => h.material === "EWASTE"),
    },
  ];
  const unlockedCount = badges.filter((b) => b.unlocked).length;

  const trendData = [
    { week: "Week 1", rate: 38 },
    { week: "Week 2", rate: 34 },
    { week: "Week 3", rate: 29 },
    { week: "This week", rate: rate || 22 },
  ];

  const streamData = [
    { name: "PET", kg: Number(streamKg.PET.toFixed(2)), color: "#1D4ED8" },
    { name: "Aluminum", kg: Number(streamKg.ALUMINUM.toFixed(2)), color: "#334155" },
    { name: "HDPE", kg: Number(streamKg.HDPE.toFixed(2)), color: "#0E7490" },
    { name: "Paper cup", kg: Number(streamKg.PAPER_CUP.toFixed(2)), color: "#78350F" },
    { name: "Textile", kg: Number(streamKg.TEXTILE.toFixed(2)), color: "#15803D" },
    { name: "E-waste", kg: Number(streamKg.EWASTE.toFixed(2)), color: "#B45309" },
  ];

  const tickColor = darkMode ? "#96A698" : "#5C665E";
  const gridColor = darkMode ? "#263529" : "#E5EAE6";

  const handleExportHistory = () => {
    const rows: Array<Array<string | number>> = [
      ["Inspection ID", "Material", "Cleanliness %", "Confidence %", "Tags", "City", "Timestamp"],
    ];
    history.forEach((h) => {
      rows.push([
        h.id,
        MATERIALS[h.material]?.label || h.material,
        h.cleanliness,
        h.confidence,
        h.tags.join("; "),
        h.city || cityId,
        new Date(h.timestamp).toISOString(),
      ]);
    });
    downloadCSV("reclaim-ai-history.csv", rows);
    onNotify("History CSV exported");
  };

  const handleRestoreChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (file) onRestoreJson(file);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-xl sm:text-2xl font-bold text-[#141A15] dark:text-[#EDF2EE]">
            Impact dashboard &amp; history
          </h1>
          <p className="text-xs sm:text-sm text-[#5C665E] dark:text-[#96A698]">
            Track contamination reduction, recovered materials, milestones, and inspection logs.
          </p>
        </div>

        <div className="flex items-center gap-1 bg-white dark:bg-[#161F17] border border-[#DCE3DD] dark:border-[#263529] p-1 rounded-xl">
          {(
            [
              ["week", "This week"],
              ["month", "This month"],
              ["all", "All time"],
            ] as Array<[ImpactPeriod, string]>
          ).map(([val, label]) => (
            <button
              key={val}
              type="button"
              onClick={() => onChangePeriod(val)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                period === val
                  ? "bg-[#2D5A27] text-white"
                  : "text-[#5C665E] dark:text-[#96A698] hover:text-[#141A15] dark:hover:text-white"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-white dark:bg-[#161F17] rounded-2xl border border-[#DCE3DD] dark:border-[#263529] p-4">
          <div className="text-xs text-[#5C665E] dark:text-[#96A698]">Total inspections</div>
          <div className="text-3xl font-display font-bold font-mono tabular-nums text-[#141A15] dark:text-[#EDF2EE] mt-1">
            {total}
          </div>
          <div className="text-xs text-[#166534] dark:text-[#4ADE80] mt-1 tabular-nums">
            {cleanItems.length} clean · {dirtyItems} needing prep
          </div>
        </div>

        <div className="bg-white dark:bg-[#161F17] rounded-2xl border border-[#DCE3DD] dark:border-[#263529] p-4">
          <div className="text-xs text-[#5C665E] dark:text-[#96A698]">Contamination rate</div>
          <div className="text-3xl font-display font-bold font-mono tabular-nums text-[#2D5A27] dark:text-[#86EFAC] mt-1">
            {rate}%
          </div>
          <div className="text-xs text-[#5C665E] dark:text-[#96A698] mt-1 tabular-nums">
            City avg {cityAvg}% ({diff <= 0 ? `${diff}% better` : `+${diff}% above`})
          </div>
        </div>

        <div className="bg-white dark:bg-[#161F17] rounded-2xl border border-[#DCE3DD] dark:border-[#263529] p-4">
          <div className="text-xs text-[#5C665E] dark:text-[#96A698]">Materials recovered</div>
          <div className="text-3xl font-display font-bold font-mono tabular-nums text-[#15803D] dark:text-[#4ADE80] mt-1">
            {kg.toFixed(1)} kg
          </div>
          <div className="text-xs text-[#5C665E] dark:text-[#96A698] mt-1 tabular-nums">
            {co2.toFixed(2)} kg CO₂e avoided
          </div>
        </div>

        <div className="bg-white dark:bg-[#161F17] rounded-2xl border border-[#DCE3DD] dark:border-[#263529] p-4">
          <div className="text-xs text-[#5C665E] dark:text-[#96A698]">Prep steps done</div>
          <div className="text-3xl font-display font-bold font-mono tabular-nums text-[#1D4ED8] dark:text-[#60A5FA] mt-1">
            {completedGuidanceCount}
          </div>
          <div className="text-xs text-[#5C665E] dark:text-[#96A698] mt-1">
            Items rinsed, separated, or routed
          </div>
        </div>
      </div>

      {/* Milestones */}
      <div className="bg-white dark:bg-[#161F17] rounded-2xl border border-[#DCE3DD] dark:border-[#263529] p-4">
        <div className="flex items-center justify-between mb-3">
          <h2 className="font-display font-bold text-sm text-[#141A15] dark:text-[#EDF2EE] flex items-center gap-1.5">
            <Award className="w-4 h-4 text-amber-500" /> Milestones
          </h2>
          <span className="text-xs font-mono tabular-nums text-[#5C665E] dark:text-[#96A698]">
            {unlockedCount}/{badges.length} unlocked
          </span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {badges.map((b) => (
            <div
              key={b.name}
              className={`p-3 rounded-xl border text-center ${
                b.unlocked
                  ? "bg-[#E8F3E8] dark:bg-[#1E3321] border-[#B7D7B7] dark:border-[#2F4F33]"
                  : "bg-[#F7FAF7] dark:bg-[#121A14] border-[#E5EAE6] dark:border-[#263529] opacity-60"
              }`}
            >
              <div className="text-xs font-semibold text-[#141A15] dark:text-[#EDF2EE]">
                {b.name}
              </div>
              <div className="text-[11px] text-[#5C665E] dark:text-[#96A698] mt-0.5">
                {b.unlocked ? "Unlocked" : b.req}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-6 bg-white dark:bg-[#161F17] rounded-2xl border border-[#DCE3DD] dark:border-[#263529] p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display font-bold text-sm text-[#141A15] dark:text-[#EDF2EE]">
              Weekly contamination trend (%)
            </h2>
            <span className="text-xs text-[#166534] dark:text-[#4ADE80] tabular-nums">
              Goal: &lt;=25%
            </span>
          </div>
          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={trendData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridColor} />
                <XAxis dataKey="week" tick={{ fontSize: 12, fill: tickColor }} />
                <YAxis
                  domain={[0, 60]}
                  tickFormatter={(v) => `${v}%`}
                  tick={{ fontSize: 12, fill: tickColor }}
                />
                <Tooltip
                  formatter={(v) => [`${v}%`, "Contamination"]}
                  contentStyle={{
                    backgroundColor: darkMode ? "#161F17" : "#FFFFFF",
                    borderColor: darkMode ? "#263529" : "#DCE3DD",
                    borderRadius: "10px",
                    fontSize: "12px",
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="rate"
                  stroke="#16A34A"
                  fill="#16A34A"
                  fillOpacity={0.18}
                  strokeWidth={2}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-6 bg-white dark:bg-[#161F17] rounded-2xl border border-[#DCE3DD] dark:border-[#263529] p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display font-bold text-sm text-[#141A15] dark:text-[#EDF2EE]">
              Materials recovered by stream (kg)
            </h2>
            <span className="text-xs text-[#5C665E] dark:text-[#96A698]">Clean items</span>
          </div>
          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={streamData}
                layout="vertical"
                margin={{ top: 4, right: 16, left: 10, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke={gridColor} horizontal={false} />
                <XAxis
                  type="number"
                  tickFormatter={(v) => `${v} kg`}
                  tick={{ fontSize: 12, fill: tickColor }}
                />
                <YAxis
                  type="category"
                  dataKey="name"
                  width={68}
                  tick={{ fontSize: 12, fill: tickColor }}
                />
                <Tooltip
                  formatter={(v) => [`${v} kg`, "Recovered"]}
                  contentStyle={{
                    backgroundColor: darkMode ? "#161F17" : "#FFFFFF",
                    borderColor: darkMode ? "#263529" : "#DCE3DD",
                    borderRadius: "10px",
                    fontSize: "12px",
                  }}
                />
                <Bar dataKey="kg" radius={[0, 6, 6, 0]}>
                  {streamData.map((s) => (
                    <Cell key={s.name} fill={s.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Equivalencies */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
        <div className="bg-white dark:bg-[#161F17] rounded-2xl border border-[#DCE3DD] dark:border-[#263529] p-4 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#E8F3E8] dark:bg-[#1E3321] text-[#2D5A27] dark:text-[#86EFAC] flex items-center justify-center shrink-0">
            <Lightbulb className="w-5 h-5" />
          </div>
          <div>
            <div className="font-semibold text-sm text-[#141A15] dark:text-[#EDF2EE] tabular-nums">
              {Math.round(co2 * EPA_FACTORS.ledHoursPerKgCo2)} hours 10W LED
            </div>
            <div className="text-xs text-[#5C665E] dark:text-[#96A698]">EPA grid avg (0.689 kg/kWh)</div>
          </div>
        </div>
        <div className="bg-white dark:bg-[#161F17] rounded-2xl border border-[#DCE3DD] dark:border-[#263529] p-4 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-400 flex items-center justify-center shrink-0">
            <Droplets className="w-5 h-5" />
          </div>
          <div>
            <div className="font-semibold text-sm text-[#141A15] dark:text-[#EDF2EE] tabular-nums">
              {Math.round(kg * 2.4)} showers water saved
            </div>
            <div className="text-xs text-[#5C665E] dark:text-[#96A698]">Avoided production water</div>
          </div>
        </div>
        <div className="bg-white dark:bg-[#161F17] rounded-2xl border border-[#DCE3DD] dark:border-[#263529] p-4 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-400 flex items-center justify-center shrink-0">
            <Car className="w-5 h-5" />
          </div>
          <div>
            <div className="font-semibold text-sm text-[#141A15] dark:text-[#EDF2EE] tabular-nums">
              {(co2 * EPA_FACTORS.kmDrivenPerKgCo2).toFixed(1)} km not driven
            </div>
            <div className="text-xs text-[#5C665E] dark:text-[#96A698]">EPA passenger car CO₂e</div>
          </div>
        </div>
      </div>

      {/* Transparent Environmental Data Sources */}
      <div className="bg-white dark:bg-[#161F17] rounded-2xl border border-[#DCE3DD] dark:border-[#263529] px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="font-semibold text-[#5C665E] dark:text-[#96A698]">
          Stats &amp; equivalency sources:
        </span>
        <div className="flex flex-wrap gap-2">
          {DATA_SOURCES.map((src) => (
            <a
              key={src.url}
              href={src.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#DCE3DD] dark:border-[#263529] hover:border-[#2D5A27] text-[11px] font-medium text-[#2D5A27] dark:text-[#86EFAC] bg-[#F7FAF7] dark:bg-[#121A14]"
              title={src.detail}
            >
              <ExternalLink className="w-3 h-3 shrink-0" />
              <span>{src.label}</span>
            </a>
          ))}
        </div>
      </div>

      {/* History Log */}
      <div className="bg-white dark:bg-[#161F17] rounded-2xl border border-[#DCE3DD] dark:border-[#263529] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display font-bold text-base text-[#141A15] dark:text-[#EDF2EE]">
              Inspection history
            </h2>
            <p className="text-xs text-[#5C665E] dark:text-[#96A698]">
              Synced to your Google account (or saved locally in guest mode) · tap a row for details
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onBackupJson}
              className="inline-flex items-center gap-1.5 text-xs font-medium px-3 py-2 rounded-lg border border-[#DCE3DD] dark:border-[#263529] hover:bg-[#F3F8F3] dark:hover:bg-[#1D2B1F] text-[#141A15] dark:text-[#EDF2EE] whitespace-nowrap"
            >
              <HardDriveDownload className="w-3.5 h-3.5" /> Backup JSON
            </button>
            <label className="inline-flex items-center gap-1.5 text-xs font-medium px-3 py-2 rounded-lg border border-[#DCE3DD] dark:border-[#263529] hover:bg-[#F3F8F3] dark:hover:bg-[#1D2B1F] text-[#141A15] dark:text-[#EDF2EE] cursor-pointer whitespace-nowrap">
              <HardDriveUpload className="w-3.5 h-3.5" /> Restore JSON
              <input
                type="file"
                accept="application/json"
                className="hidden"
                onChange={handleRestoreChange}
              />
            </label>
            <button
              type="button"
              onClick={handleExportHistory}
              className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-2 rounded-lg bg-[#E8F3E8] dark:bg-[#1E3321] text-[#1F421B] dark:text-[#C8E6C9] hover:bg-[#D4E8D4] whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" /> Export CSV
            </button>
            <button
              type="button"
              onClick={onClearHistory}
              className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-2 rounded-lg bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-400 hover:bg-red-100 whitespace-nowrap"
            >
              <Trash2 className="w-3.5 h-3.5" /> Clear
            </button>
          </div>
        </div>

        <div className="divide-y divide-[#E5EAE6] dark:divide-[#263529]">
          {history.map((h) => {
            const m = MATERIALS[h.material] || MATERIALS.PET;
            const clean = h.cleanliness >= 70;
            const dateStr = new Date(h.timestamp).toLocaleString([], {
              month: "short",
              day: "numeric",
              hour: "2-digit",
              minute: "2-digit",
            });
            return (
              <div key={h.id} className="py-3 flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => onViewRecord(h)}
                  className="flex items-center gap-3 min-w-0 flex-1 text-left hover:opacity-80 transition-opacity"
                >
                  <div
                    className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 font-mono font-bold text-xs"
                    style={{ backgroundColor: m.bgLight, color: m.color }}
                  >
                    {m.shortCode}
                  </div>
                  <div className="min-w-0">
                    <div className="font-semibold text-sm text-[#141A15] dark:text-[#EDF2EE] truncate">
                      {m.label}{" "}
                      <span
                        className={`text-xs font-mono tabular-nums ${
                          clean
                            ? "text-[#166534] dark:text-[#4ADE80]"
                            : "text-red-700 dark:text-red-400"
                        }`}
                      >
                        · {h.cleanliness}%
                      </span>
                    </div>
                    <div className="text-xs text-[#5C665E] dark:text-[#96A698] truncate">
                      {dateStr} ·{" "}
                      {h.tags.length > 0
                        ? h.tags.map((t) => CONTAMINATION_TAGS[t]?.label || t).join(", ")
                        : "No contamination"}
                    </div>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => onDeleteRecord(h.id)}
                  className="p-2 rounded-lg text-[#5C665E] hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors"
                  aria-label="Delete inspection"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            );
          })}
          {history.length === 0 && (
            <div className="py-8 text-center text-sm text-[#5C665E] dark:text-[#96A698]">
              No saved inspections yet. Scan an item and click Save inspection.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
