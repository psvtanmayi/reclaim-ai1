import { useState } from "react";
import {
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
} from "recharts";
import {
  Copy,
  Download,
  ExternalLink,
  PlusCircle,
  Printer,
  ScanLine,
  SlidersHorizontal,
  Sparkles,
} from "lucide-react";
import {
  CITIES,
  CONTAMINATION_TAGS,
  DATA_SOURCES,
  EPA_FACTORS,
  MATERIALS,
} from "../data/reclaimData";
import type { BatchItem, CityId, ContaminationTagId } from "../types";
import { copyToClipboard, downloadCSV } from "../utils/reclaimEngine";

interface BatchesViewProps {
  cityId: CityId;
  darkMode: boolean;
  batches: BatchItem[];
  selectedBatchId: string;
  onSelectBatch: (id: string) => void;
  onOpenNewBatch: () => void;
  onInspectIntoBatch: (id: string) => void;
  onToggleAction: (batchId: string, idx: number) => void;
  onMarkAllActions: (batchId: string) => void;
  onOpenRecommendedNgo: (category: string) => void;
  onNotify: (msg: string, type?: "success" | "warning" | "error" | "info") => void;
}

const ACTION_CHECKLIST = [
  "Rinse all PET and HDPE containers before scanning",
  "Separate non-recyclable caps and coffee cup lids",
  "Route textiles and e-waste to dedicated local drop-offs",
];

export function BatchesView({
  cityId,
  darkMode,
  batches,
  selectedBatchId,
  onSelectBatch,
  onOpenNewBatch,
  onInspectIntoBatch,
  onToggleAction,
  onMarkAllActions,
  onOpenRecommendedNgo,
  onNotify,
}: BatchesViewProps) {
  const [simTarget, setSimTarget] = useState(15);
  const city = CITIES[cityId] || CITIES.bengaluru;
  const batch = batches.find((b) => b.id === selectedBatchId) || batches[0];

  if (!batch) {
    return (
      <div className="bg-white dark:bg-[#161F17] rounded-2xl border border-[#DCE3DD] dark:border-[#263529] p-10 text-center space-y-4">
        <h2 className="font-display font-bold text-lg text-[#141A15] dark:text-[#EDF2EE]">
          No batches created yet
        </h2>
        <p className="text-sm text-[#5C665E] dark:text-[#96A698]">
          Start a shift audit or school class project to track contamination rates over time.
        </p>
        <button
          type="button"
          onClick={onOpenNewBatch}
          className="inline-flex items-center gap-2 bg-[#2D5A27] hover:bg-[#1F421B] text-white font-semibold text-sm px-4 py-2.5 rounded-xl"
        >
          <PlusCircle className="w-4 h-4" /> Create first batch
        </button>
      </div>
    );
  }

  const total = batch.items.length;
  const contamItems = batch.items.filter((i) => i.tags.length > 0);
  const contamRate = total > 0 ? Math.round((contamItems.length / total) * 100) : 0;
  const delta = contamRate - batch.baselineRate;

  let netCo2 = 0;
  let totalKg = 0;
  let textileCount = 0;
  let ewasteCount = 0;
  const tagCounts: Partial<Record<ContaminationTagId, number>> = {};

  batch.items.forEach((item) => {
    const m = MATERIALS[item.material] || MATERIALS.PET;
    if (item.material === "TEXTILE") textileCount++;
    if (item.material === "EWASTE") ewasteCount++;
    if (item.tags.length === 0 || item.cleanliness >= 70) {
      netCo2 += m.cleanCo2Avoided;
      totalKg += m.recoveredKg;
    } else {
      netCo2 -= m.dirtyCo2Emitted;
    }
    item.tags.forEach((t) => {
      tagCounts[t] = (tagCounts[t] || 0) + 1;
    });
  });

  const sortedTags = (Object.entries(tagCounts) as Array<[ContaminationTagId, number]>).sort(
    (a, b) => b[1] - a[1]
  );
  const topTag = sortedTags[0];
  const recCat = topTag ? CONTAMINATION_TAGS[topTag[0]].ngoCat : "Recyclables";

  const chartData =
    sortedTags.length > 0
      ? sortedTags.map(([k, v]) => ({
          name: CONTAMINATION_TAGS[k].label,
          value: v,
          color: CONTAMINATION_TAGS[k].color,
        }))
      : [{ name: "Clean items", value: Math.max(1, total), color: "#16A34A" }];

  // Live What-If simulation driven strictly by THIS batch's actual flagged items & material factors
  const targetMaxFlagged = Math.floor((simTarget / 100) * total);
  const itemsToFix = Math.max(0, contamItems.length - targetMaxFlagged);
  const rankedFixCandidates = [...contamItems]
    .map((item) => {
      const m = MATERIALS[item.material] || MATERIALS.PET;
      const isBlocked = !(item.tags.length === 0 || item.cleanliness >= 70);
      return {
        item,
        isBlocked,
        kgGain: isBlocked ? m.recoveredKg : 0,
        co2Swing: isBlocked ? m.cleanCo2Avoided + m.dirtyCo2Emitted : 0,
      };
    })
    .sort((a, b) => b.co2Swing - a.co2Swing || b.kgGain - a.kgGain);

  const rescued = rankedFixCandidates.slice(0, itemsToFix);
  const extraKg = rescued.reduce((sum, r) => sum + r.kgGain, 0);
  const extraCo2 = rescued.reduce((sum, r) => sum + r.co2Swing, 0);
  const blockedRescuedCount = rescued.filter((r) => r.isBlocked).length;
  const projectedRate =
    total > 0 ? Math.round(((contamItems.length - itemsToFix) / total) * 100) : 0;
  const reductionPct =
    contamRate > 0 ? Math.round(((contamRate - projectedRate) / contamRate) * 100) : 0;

  const handleCopySummary = async () => {
    const txt = [
      `RECLAIM AI Batch Report: ${batch.name} (${batch.type})`,
      `Items Inspected: ${total}/${batch.targetCount}`,
      `Contamination Rate: ${contamRate}% (${contamItems.length} contaminated)`,
      `Baseline Comparison: ${delta >= 0 ? "+" : ""}${delta} pts vs ${batch.baselineRate}%`,
    ].join("\n");
    const ok = await copyToClipboard(txt);
    onNotify(ok ? "Batch summary copied" : "Could not copy summary", ok ? "success" : "error");
  };

  const handleExportCsv = () => {
    const rows: Array<Array<string | number>> = [
      ["Batch", "Material", "Cleanliness %", "Tags", "Timestamp"],
    ];
    batch.items.forEach((item) => {
      rows.push([
        batch.name,
        MATERIALS[item.material]?.label || item.material,
        item.cleanliness,
        item.tags.join("; "),
        new Date(item.timestamp).toISOString(),
      ]);
    });
    downloadCSV(`${batch.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.csv`, rows);
    onNotify("Batch CSV downloaded");
  };

  return (
    <div className="space-y-6">
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-xl sm:text-2xl font-bold text-[#141A15] dark:text-[#EDF2EE]">
            Batch intelligence
          </h1>
          <p className="text-xs sm:text-sm text-[#5C665E] dark:text-[#96A698]">
            Aggregate inspections across shifts, school classes, or weekly audits.
          </p>
        </div>
        <div className="flex items-center gap-2 no-print">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 bg-white dark:bg-[#161F17] hover:bg-[#F3F8F3] dark:hover:bg-[#1D2B1F] border border-[#DCE3DD] dark:border-[#263529] text-[#141A15] dark:text-[#EDF2EE] font-medium text-xs sm:text-sm px-3.5 py-2.5 rounded-xl transition-colors min-h-[44px] whitespace-nowrap"
          >
            <Printer className="w-4 h-4" /> Print report
          </button>
          <button
            type="button"
            onClick={onOpenNewBatch}
            className="inline-flex items-center gap-2 bg-[#2D5A27] hover:bg-[#1F421B] text-white font-semibold text-xs sm:text-sm px-4 py-2.5 rounded-xl transition-colors min-h-[44px] whitespace-nowrap"
          >
            <PlusCircle className="w-4 h-4" /> New batch
          </button>
        </div>
      </div>

      {/* Batch Switcher */}
      <div className="flex gap-2.5 overflow-x-auto pb-1 no-scrollbar no-print">
        {batches.map((b) => {
          const active = b.id === batch.id;
          return (
            <button
              key={b.id}
              type="button"
              onClick={() => onSelectBatch(b.id)}
              className={`shrink-0 px-4 py-2.5 rounded-xl border text-left transition-colors ${
                active
                  ? "bg-[#2D5A27] text-white border-[#2D5A27]"
                  : "bg-white dark:bg-[#161F17] text-[#141A15] dark:text-[#EDF2EE] border-[#DCE3DD] dark:border-[#263529] hover:border-[#2D5A27]"
              }`}
            >
              <div className="text-xs font-semibold whitespace-nowrap">{b.name}</div>
              <div
                className={`text-[11px] tabular-nums mt-0.5 ${
                  active ? "text-[#C8E6C9]" : "text-[#5C665E] dark:text-[#96A698]"
                }`}
              >
                {b.type} · {b.items.length}/{b.targetCount}
              </div>
            </button>
          );
        })}
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-white dark:bg-[#161F17] rounded-2xl border border-[#DCE3DD] dark:border-[#263529] p-4">
          <div className="text-xs text-[#5C665E] dark:text-[#96A698]">Items inspected</div>
          <div className="text-2xl sm:text-3xl font-display font-bold font-mono tabular-nums text-[#141A15] dark:text-[#EDF2EE] mt-1">
            {total}/{batch.targetCount}
          </div>
          <div className="w-full h-1.5 bg-[#E5EAE6] dark:bg-[#263529] rounded-full mt-2.5 overflow-hidden">
            <div
              className="h-full bg-[#16A34A] rounded-full"
              style={{ width: `${Math.min(100, Math.round((total / Math.max(1, batch.targetCount)) * 100))}%` }}
            />
          </div>
        </div>

        <div className="bg-white dark:bg-[#161F17] rounded-2xl border border-[#DCE3DD] dark:border-[#263529] p-4">
          <div className="text-xs text-[#5C665E] dark:text-[#96A698]">Contamination rate</div>
          <div className="flex items-baseline gap-2 mt-1">
            <span className="text-2xl sm:text-3xl font-display font-bold font-mono tabular-nums text-red-700 dark:text-red-400">
              {contamRate}%
            </span>
            <span
              className={`text-xs font-semibold tabular-nums ${
                delta > 0 ? "text-red-600 dark:text-red-400" : "text-[#166534] dark:text-[#4ADE80]"
              }`}
            >
              {delta >= 0 ? `+${delta}` : delta} pts
            </span>
          </div>
          <div className="text-[11px] text-[#5C665E] dark:text-[#96A698] mt-1 tabular-nums">
            {contamItems.length} of {total} flagged
          </div>
        </div>

        <div className="bg-white dark:bg-[#161F17] rounded-2xl border border-[#DCE3DD] dark:border-[#263529] p-4">
          <div className="text-xs text-[#5C665E] dark:text-[#96A698]">Net CO₂e impact</div>
          <div
            className={`text-2xl sm:text-3xl font-display font-bold font-mono tabular-nums mt-1 ${
              netCo2 >= 0
                ? "text-[#166534] dark:text-[#4ADE80]"
                : "text-red-700 dark:text-red-400"
            }`}
          >
            {netCo2 >= 0 ? "+" : ""}
            {netCo2.toFixed(2)} kg
          </div>
          <div className="text-[11px] text-[#5C665E] dark:text-[#96A698] mt-1">
            Clean vs. contaminated path
          </div>
        </div>

        <div className="bg-white dark:bg-[#161F17] rounded-2xl border border-[#DCE3DD] dark:border-[#263529] p-4">
          <div className="text-xs text-[#5C665E] dark:text-[#96A698]">Materials recovered</div>
          <div className="text-2xl sm:text-3xl font-display font-bold font-mono tabular-nums text-[#15803D] dark:text-[#86EFAC] mt-1">
            {totalKg.toFixed(1)} kg
          </div>
          <div className="text-[11px] text-[#5C665E] dark:text-[#96A698] mt-1 tabular-nums">
            {Math.max(0, Math.round(netCo2 * EPA_FACTORS.ledHoursPerKgCo2))} hrs 10W LED (EPA grid)
          </div>
        </div>
      </div>

      {/* Batch Detail Bar */}
      <div className="bg-white dark:bg-[#161F17] rounded-2xl border border-[#DCE3DD] dark:border-[#263529] p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
            <h2 className="font-display font-bold text-base text-[#141A15] dark:text-[#EDF2EE]">
              {batch.name}
            </h2>
            <span className="text-xs text-[#5C665E] dark:text-[#96A698]">
              {batch.type}
              {batch.projectCode ? ` · Join code: ${batch.projectCode}` : ""}
            </span>
          </div>
          <p className="text-xs text-[#5C665E] dark:text-[#96A698]">
            {topTag
              ? `Top issue: ${CONTAMINATION_TAGS[topTag[0]].label} (${topTag[1]} items · ${Math.round(
                  (topTag[1] / Math.max(1, total)) * 100
                )}% of batch).`
              : "Zero contamination detected in this batch."}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 no-print">
          <button
            type="button"
            onClick={() => onInspectIntoBatch(batch.id)}
            className="inline-flex items-center gap-1.5 bg-[#15803D] hover:bg-[#166534] text-white text-xs font-semibold px-3.5 py-2 rounded-lg transition-colors whitespace-nowrap"
          >
            <ScanLine className="w-3.5 h-3.5" /> Inspect into batch
          </button>
          <button
            type="button"
            onClick={handleCopySummary}
            className="inline-flex items-center gap-1.5 border border-[#DCE3DD] dark:border-[#263529] hover:bg-[#F3F8F3] dark:hover:bg-[#1D2B1F] text-[#141A15] dark:text-[#EDF2EE] text-xs font-medium px-3 py-2 rounded-lg transition-colors whitespace-nowrap"
          >
            <Copy className="w-3.5 h-3.5" /> Copy summary
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 border border-[#DCE3DD] dark:border-[#263529] hover:bg-[#F3F8F3] dark:hover:bg-[#1D2B1F] text-[#141A15] dark:text-[#EDF2EE] text-xs font-medium px-3 py-2 rounded-lg transition-colors whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" /> Export CSV
          </button>
        </div>
      </div>

      {/* NGO Recommendation Strip */}
      <div className="bg-[#E8F3E8] dark:bg-[#1A2B1D] border border-[#B7D7B7] dark:border-[#2F4F33] rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm no-print">
        <div className="flex items-center gap-2 text-[#1F421B] dark:text-[#C8E6C9]">
          <Sparkles className="w-4 h-4 shrink-0" />
          <span>
            {topTag
              ? `Top issue is ${CONTAMINATION_TAGS[topTag[0]].label} — local ${recCat} partners are ready in ${city.short}.`
              : `Find specialized textile or e-waste partners in ${city.short}.`}
          </span>
        </div>
        <button
          type="button"
          onClick={() => onOpenRecommendedNgo(recCat)}
          className="px-3 py-1.5 rounded-lg bg-[#2D5A27] text-white text-xs font-semibold hover:bg-[#1F421B] transition-colors whitespace-nowrap"
        >
          View {recCat} drop-offs
        </button>
      </div>

      {/* Charts + Simulator */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-6 bg-white dark:bg-[#161F17] rounded-2xl border border-[#DCE3DD] dark:border-[#263529] p-5 space-y-3">
          <h3 className="font-display font-bold text-sm text-[#141A15] dark:text-[#EDF2EE]">
            Contamination breakdown
          </h3>
          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={chartData}
                  dataKey="value"
                  nameKey="name"
                  innerRadius="52%"
                  outerRadius="78%"
                  paddingAngle={2}
                >
                  {chartData.map((entry) => (
                    <Cell key={entry.name} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{
                    backgroundColor: darkMode ? "#161F17" : "#FFFFFF",
                    borderColor: darkMode ? "#263529" : "#DCE3DD",
                    borderRadius: "10px",
                    fontSize: "12px",
                  }}
                />
                <Legend wrapperStyle={{ fontSize: "12px" }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="divide-y divide-[#E5EAE6] dark:divide-[#263529] pt-2 text-xs">
            {sortedTags.slice(0, 3).map(([k, v], idx) => (
              <div key={k} className="py-2 flex items-center justify-between">
                <span className="font-medium text-[#141A15] dark:text-[#EDF2EE]">
                  {idx + 1}. {CONTAMINATION_TAGS[k].label}
                </span>
                <span className="font-mono tabular-nums text-[#5C665E] dark:text-[#96A698]">
                  {v} items ({Math.round((v / Math.max(1, total)) * 100)}%)
                </span>
              </div>
            ))}
            {sortedTags.length === 0 && (
              <div className="py-2 text-[#166534] dark:text-[#4ADE80] font-medium">
                No contamination tags recorded yet.
              </div>
            )}
          </div>
        </div>

        <div className="lg:col-span-6 space-y-5">
          <div className="bg-[#1B3B18] text-white rounded-2xl p-5 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display font-bold text-sm flex items-center gap-1.5">
                <SlidersHorizontal className="w-4 h-4 text-[#A5D6A7]" />
                Stream improvement simulator
              </h3>
              <span className="text-xs font-mono tabular-nums text-[#C8E6C9]">
                Target: {simTarget}%
              </span>
            </div>
            <p className="text-xs text-[#D9F2DA]">
              Drag to simulate fixing the highest-impact flagged items inside this batch:
            </p>
            <input
              type="range"
              min={0}
              max={60}
              value={simTarget}
              onChange={(e) => setSimTarget(Number(e.target.value))}
              className="w-full accent-[#86EFAC] cursor-pointer"
              aria-label="Target contamination rate slider"
            />
            <div className="grid grid-cols-3 gap-3 pt-2 border-t border-white/15">
              <div>
                <div className="text-[11px] text-[#C8E6C9]">Reduction vs current</div>
                <div className="text-lg font-display font-bold font-mono tabular-nums">
                  {reductionPct}%
                </div>
                <div className="text-[10px] text-[#C8E6C9]/80 tabular-nums">
                  {itemsToFix} item{itemsToFix === 1 ? "" : "s"} fixed
                </div>
              </div>
              <div>
                <div className="text-[11px] text-[#C8E6C9]">Extra recovered</div>
                <div className="text-lg font-display font-bold font-mono tabular-nums">
                  +{extraKg.toFixed(1)} kg
                </div>
                <div className="text-[10px] text-[#C8E6C9]/80 tabular-nums">
                  {blockedRescuedCount} unblocked (&lt;70%)
                </div>
              </div>
              <div>
                <div className="text-[11px] text-[#C8E6C9]">CO₂e swing avoided</div>
                <div className="text-lg font-display font-bold font-mono tabular-nums">
                  +{extraCo2.toFixed(2)} kg
                </div>
                <div className="text-[10px] text-[#C8E6C9]/80 tabular-nums">
                  New rate: {projectedRate}%
                </div>
              </div>
            </div>
            <p className="text-[11px] text-[#D9F2DA]/90 leading-relaxed">
              {total === 0
                ? "Log items into this batch to run a live simulation on your actual data."
                : itemsToFix === 0
                ? `This batch (${contamRate}%) already meets your ${simTarget}% target. Slide lower to simulate rescuing more items.`
                : `Computed directly from the ${itemsToFix} highest-CO₂e flagged item${
                    itemsToFix === 1 ? "" : "s"
                  } in this batch (landfill penalty flipped to clean recovery).`}{" "}
              {simTarget <= 15
                ? "Clears the 15–25% municipal rejection band (avg 17% US inbound)."
                : simTarget <= 25
                ? "Inside the 15–25% municipal rejection risk band — aim below 15%."
                : "Above 25% — high risk of whole-load rejection."}
            </p>
            <div className="pt-2.5 border-t border-white/15 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[10px] text-[#C8E6C9]">
              <span className="font-semibold uppercase tracking-wide text-white/80">Sources:</span>
              {DATA_SOURCES.map((src) => (
                <a
                  key={src.url}
                  href={src.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 underline decoration-white/40 hover:text-white"
                >
                  <ExternalLink className="w-2.5 h-2.5 shrink-0" />
                  <span>{src.label}</span>
                </a>
              ))}
            </div>
          </div>

          <div className="bg-white dark:bg-[#161F17] rounded-2xl border border-[#DCE3DD] dark:border-[#263529] p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-sm text-[#141A15] dark:text-[#EDF2EE]">
                Action checklist
              </h3>
              <button
                type="button"
                onClick={() => onMarkAllActions(batch.id)}
                className="text-xs font-semibold text-[#2D5A27] dark:text-[#86EFAC] hover:underline"
              >
                Mark all done
              </button>
            </div>
            <div className="divide-y divide-[#E5EAE6] dark:divide-[#263529]">
              {ACTION_CHECKLIST.map((txt, idx) => {
                const checked = batch.checkedActions.includes(idx);
                return (
                  <label
                    key={txt}
                    className="flex items-center gap-2.5 py-2.5 cursor-pointer text-xs sm:text-sm"
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => onToggleAction(batch.id, idx)}
                      className="w-4 h-4 accent-[#2D5A27] rounded shrink-0"
                    />
                    <span
                      className={
                        checked
                          ? "line-through text-[#5C665E] dark:text-[#96A698]"
                          : "text-[#141A15] dark:text-[#EDF2EE]"
                      }
                    >
                      {txt}
                    </span>
                  </label>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Batch Log Table */}
      <div className="bg-white dark:bg-[#161F17] rounded-2xl border border-[#DCE3DD] dark:border-[#263529] p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-display font-bold text-sm text-[#141A15] dark:text-[#EDF2EE]">
            Inspection log
          </h3>
          <span className="text-xs text-[#5C665E] dark:text-[#96A698] tabular-nums">
            Textiles: {textileCount} · E-Waste: {ewasteCount}
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs sm:text-sm border-collapse">
            <thead>
              <tr className="border-b border-[#DCE3DD] dark:border-[#263529] text-[#5C665E] dark:text-[#96A698] text-xs font-medium">
                <th className="py-2 pr-4">Material</th>
                <th className="py-2 pr-4 text-right">Cleanliness</th>
                <th className="py-2 pr-4">Issues</th>
                <th className="py-2 pr-4">Status</th>
                <th className="py-2 text-right">Time</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5EAE6] dark:divide-[#263529]">
              {batch.items.map((item) => {
                const m = MATERIALS[item.material] || MATERIALS.PET;
                const clean = item.cleanliness >= 70;
                const timeStr = new Date(item.timestamp).toLocaleTimeString([], {
                  hour: "2-digit",
                  minute: "2-digit",
                });
                return (
                  <tr key={item.id} className="hover:bg-[#F7FAF7] dark:hover:bg-[#1C281E]">
                    <td className="py-2.5 pr-4 font-semibold text-[#141A15] dark:text-[#EDF2EE]">
                      {m.label}
                    </td>
                    <td
                      className={`py-2.5 pr-4 text-right font-mono tabular-nums font-semibold ${
                        clean
                          ? "text-[#166534] dark:text-[#4ADE80]"
                          : "text-red-700 dark:text-red-400"
                      }`}
                    >
                      {item.cleanliness}%
                    </td>
                    <td className="py-2.5 pr-4 text-xs text-[#5C665E] dark:text-[#96A698]">
                      {item.tags.length > 0
                        ? item.tags.map((t) => CONTAMINATION_TAGS[t]?.label || t).join(", ")
                        : "None"}
                    </td>
                    <td
                      className={`py-2.5 pr-4 text-xs font-semibold ${
                        clean
                          ? "text-[#166534] dark:text-[#4ADE80]"
                          : "text-amber-700 dark:text-amber-400"
                      }`}
                    >
                      {clean ? "Ready" : "Needs prep"}
                    </td>
                    <td className="py-2.5 text-right font-mono tabular-nums text-[#5C665E] dark:text-[#96A698]">
                      {timeStr}
                    </td>
                  </tr>
                );
              })}
              {batch.items.length === 0 && (
                <tr>
                  <td
                    colSpan={5}
                    className="py-8 text-center text-sm text-[#5C665E] dark:text-[#96A698]"
                  >
                    No items logged in this batch yet. Select Inspect into batch to add items.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
