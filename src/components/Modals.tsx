import React, { useState } from "react";
import { X } from "lucide-react";
import {
  CITIES,
  JUDGE_QA,
  MATERIALS,
  PITCH_SCRIPT_SECTIONS,
  TOUR_STEPS,
} from "../data/reclaimData";
import type { BatchItem, CityId, MaterialId, NewsArticle } from "../types";

export function ModalShell({
  title,
  onClose,
  maxWidth = "max-w-md",
  children,
  footer,
}: {
  title: string;
  onClose: () => void;
  maxWidth?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  return (
    <div
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        className={`bg-white dark:bg-[#161F17] border border-[#DCE3DD] dark:border-[#263529] rounded-2xl w-full ${maxWidth} max-h-[88vh] flex flex-col overflow-hidden shadow-2xl`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-[#E5EAE6] dark:border-[#263529] flex items-center justify-between gap-3">
          <h2 className="font-display font-bold text-base text-[#141A15] dark:text-[#EDF2EE]">
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#5C665E] hover:text-[#141A15] dark:hover:text-white hover:bg-[#F3F8F3] dark:hover:bg-[#1D2B1F]"
            aria-label="Close dialog"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="p-5 overflow-y-auto text-sm text-[#141A15] dark:text-[#EDF2EE]">
          {children}
        </div>
        {footer && (
          <div className="px-5 py-3 border-t border-[#E5EAE6] dark:border-[#263529] bg-[#F7FAF7] dark:bg-[#121A14] flex items-center justify-end gap-2">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}

export function CityModal({
  currentCity,
  onSelectCity,
  onClose,
  onNotify,
}: {
  currentCity: CityId;
  onSelectCity: (city: CityId) => void;
  onClose: () => void;
  onNotify: (msg: string, type?: "success" | "warning" | "error" | "info") => void;
}) {
  const [postal, setPostal] = useState("");

  const mapPostal = () => {
    const val = postal.trim();
    if (!val) {
      onNotify("Enter a postal code first", "warning");
      return;
    }
    const sum = val.split("").reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
    const mapped: CityId = (["city-a", "city-b", "city-c"] as CityId[])[sum % 3];
    onSelectCity(mapped);
    onNotify(`Mapped ${val} to ${CITIES[mapped].name}`);
  };

  return (
    <ModalShell title="Select municipal rules region" onClose={onClose}>
      <div className="space-y-4">
        <p className="text-xs text-[#5C665E] dark:text-[#96A698]">
          Changes readiness checks, corrective guidance steps, local drop-offs, and waste news live.
        </p>
        <div className="space-y-2">
          {Object.values(CITIES).map((city) => {
            const active = city.id === currentCity;
            return (
              <button
                key={city.id}
                type="button"
                onClick={() => onSelectCity(city.id)}
                className={`w-full text-left p-3.5 rounded-xl border transition-colors ${
                  active
                    ? "border-[#2D5A27] bg-[#E8F3E8] dark:bg-[#1E3321]"
                    : "border-[#DCE3DD] dark:border-[#263529] hover:border-[#2D5A27]"
                }`}
              >
                <div className="font-semibold text-sm text-[#141A15] dark:text-[#EDF2EE]">
                  {city.name}
                </div>
                <div className="text-xs text-[#5C665E] dark:text-[#96A698] mt-0.5">
                  {city.desc}
                </div>
              </button>
            );
          })}
        </div>
        <div className="pt-3 border-t border-[#E5EAE6] dark:border-[#263529] flex items-center gap-2">
          <input
            type="text"
            value={postal}
            onChange={(e) => setPostal(e.target.value)}
            placeholder="Or enter postal code (e.g. 560001)"
            className="flex-1 px-3 py-2 text-xs rounded-lg border border-[#DCE3DD] dark:border-[#263529] bg-white dark:bg-[#121A14] text-[#141A15] dark:text-[#EDF2EE] focus:outline-none focus:ring-2 focus:ring-[#2D5A27]"
          />
          <button
            type="button"
            onClick={mapPostal}
            className="px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#E8F3E8] dark:bg-[#1E3321] text-[#1F421B] dark:text-[#C8E6C9] hover:bg-[#D4E8D4] whitespace-nowrap"
          >
            Map city
          </button>
        </div>
      </div>
    </ModalShell>
  );
}

export function ManualMaterialModal({
  onSelect,
  onClose,
}: {
  onSelect: (matId: MaterialId) => void;
  onClose: () => void;
}) {
  return (
    <ModalShell title="Manual material selection" onClose={onClose}>
      <div className="space-y-3">
        <p className="text-xs text-[#5C665E] dark:text-[#96A698]">
          Override classification if lighting or angle caused a misread.
        </p>
        <div className="grid grid-cols-2 gap-2">
          {Object.values(MATERIALS).map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => onSelect(m.id)}
              className="p-3 rounded-xl border border-[#DCE3DD] dark:border-[#263529] hover:border-[#2D5A27] hover:bg-[#F3F8F3] dark:hover:bg-[#1D2B1F] text-left transition-colors"
            >
              <div className="font-semibold text-xs text-[#141A15] dark:text-[#EDF2EE]">
                {m.label}
              </div>
              <div className="text-[11px] text-[#5C665E] dark:text-[#96A698]">Manual override</div>
            </button>
          ))}
        </div>
      </div>
    </ModalShell>
  );
}

export function NewBatchModal({
  onCreate,
  onClose,
}: {
  onCreate: (batch: BatchItem) => void;
  onClose: () => void;
}) {
  const [type, setType] = useState<BatchItem["type"]>("Collection Centre");
  const [name, setName] = useState("");
  const [target, setTarget] = useState(50);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim() || "Untitled Batch";
    const safeTarget = Math.max(5, Math.min(200, Number(target) || 50));
    const code =
      type === "School Project"
        ? `RCLM-${Math.random().toString(36).substring(2, 8).toUpperCase()}`
        : "";
    onCreate({
      id: `batch-${Date.now()}`,
      name: cleanName,
      type,
      targetCount: safeTarget,
      baselineRate: 25,
      projectCode: code,
      createdAt: Date.now(),
      items: [],
      checkedActions: [],
    });
  };

  return (
    <ModalShell title="Create new batch" onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="block text-xs font-medium text-[#5C665E] dark:text-[#96A698] mb-1">
            Batch type
          </label>
          <select
            value={type}
            onChange={(e) => setType(e.target.value as BatchItem["type"])}
            className="w-full px-3 py-2.5 rounded-xl border border-[#DCE3DD] dark:border-[#263529] bg-white dark:bg-[#121A14] text-sm text-[#141A15] dark:text-[#EDF2EE] focus:outline-none focus:ring-2 focus:ring-[#2D5A27]"
          >
            <option value="Collection Centre">Collection Centre shift</option>
            <option value="School Project">School class project (generates join code)</option>
            <option value="Individual">Individual accumulation</option>
          </select>
        </div>

        <div>
          <label className="block text-xs font-medium text-[#5C665E] dark:text-[#96A698] mb-1">
            Batch name
          </label>
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g., Afternoon Shift PET Bottles"
            className="w-full px-3 py-2.5 rounded-xl border border-[#DCE3DD] dark:border-[#263529] bg-white dark:bg-[#121A14] text-sm text-[#141A15] dark:text-[#EDF2EE] focus:outline-none focus:ring-2 focus:ring-[#2D5A27]"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-[#5C665E] dark:text-[#96A698] mb-1">
            Target item count
          </label>
          <input
            type="number"
            min={5}
            max={200}
            value={target}
            onChange={(e) => setTarget(Number(e.target.value))}
            className="w-full px-3 py-2.5 rounded-xl border border-[#DCE3DD] dark:border-[#263529] bg-white dark:bg-[#121A14] text-sm text-[#141A15] dark:text-[#EDF2EE] font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-[#2D5A27]"
          />
        </div>

        <button
          type="submit"
          className="w-full bg-[#2D5A27] hover:bg-[#1F421B] text-white font-semibold text-sm py-2.5 rounded-xl transition-colors"
        >
          Start batch &amp; inspect
        </button>
      </form>
    </ModalShell>
  );
}

export function TourModal({ onClose }: { onClose: () => void }) {
  const [stepIdx, setStepIdx] = useState(0);
  const step = TOUR_STEPS[stepIdx];

  return (
    <ModalShell
      title={`Quick tour (${stepIdx + 1}/${TOUR_STEPS.length})`}
      onClose={onClose}
      footer={
        <div className="w-full flex items-center justify-between">
          <button
            type="button"
            disabled={stepIdx === 0}
            onClick={() => setStepIdx((i) => Math.max(0, i - 1))}
            className="px-3 py-1.5 rounded-lg text-xs font-medium text-[#5C665E] dark:text-[#96A698] disabled:opacity-40 hover:bg-[#E5EAE6] dark:hover:bg-[#1D2B1F]"
          >
            Back
          </button>
          <button
            type="button"
            onClick={() => {
              if (stepIdx < TOUR_STEPS.length - 1) setStepIdx((i) => i + 1);
              else onClose();
            }}
            className="px-4 py-2 rounded-lg bg-[#2D5A27] hover:bg-[#1F421B] text-white text-xs font-semibold"
          >
            {stepIdx === TOUR_STEPS.length - 1 ? "Get started" : "Next"}
          </button>
        </div>
      }
    >
      <div className="space-y-2 py-2">
        <h3 className="font-display text-lg font-bold text-[#141A15] dark:text-[#EDF2EE]">
          {step.title}
        </h3>
        <p className="text-sm text-[#5C665E] dark:text-[#96A698] leading-relaxed">
          {step.body}
        </p>
      </div>
    </ModalShell>
  );
}

export function PitchDeckModal({ onClose }: { onClose: () => void }) {
  const [tab, setTab] = useState<"script" | "qa">("script");

  return (
    <ModalShell title="Presentation script & judge Q&A" maxWidth="max-w-2xl" onClose={onClose}>
      <div className="space-y-4">
        <div className="flex items-center gap-1 p-1 bg-[#F3F8F3] dark:bg-[#121A14] rounded-xl w-fit">
          <button
            type="button"
            onClick={() => setTab("script")}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
              tab === "script"
                ? "bg-[#2D5A27] text-white"
                : "text-[#5C665E] dark:text-[#96A698]"
            }`}
          >
            3-minute script
          </button>
          <button
            type="button"
            onClick={() => setTab("qa")}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
              tab === "qa"
                ? "bg-[#2D5A27] text-white"
                : "text-[#5C665E] dark:text-[#96A698]"
            }`}
          >
            Judge Q&amp;A prep
          </button>
        </div>

        {tab === "script" ? (
          <div className="divide-y divide-[#E5EAE6] dark:divide-[#263529]">
            {PITCH_SCRIPT_SECTIONS.map((s) => (
              <div key={s.heading} className="py-3.5 first:pt-1 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-display font-bold text-sm text-[#141A15] dark:text-[#EDF2EE]">
                    {s.heading}
                  </h3>
                  <span className="font-mono text-xs text-[#2D5A27] dark:text-[#86EFAC] tabular-nums shrink-0">
                    {s.timing}
                  </span>
                </div>
                <p className="text-xs sm:text-sm text-[#2E3830] dark:text-[#C5D1C7] leading-relaxed">
                  {s.script}
                </p>
              </div>
            ))}
          </div>
        ) : (
          <div className="divide-y divide-[#E5EAE6] dark:divide-[#263529]">
            {JUDGE_QA.map((item) => (
              <div key={item.q} className="py-3.5 first:pt-1 space-y-1">
                <h3 className="font-display font-semibold text-sm text-[#141A15] dark:text-[#EDF2EE]">
                  {item.q}
                </h3>
                <p className="text-xs sm:text-sm text-[#5C665E] dark:text-[#96A698] leading-relaxed">
                  {item.a}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>
    </ModalShell>
  );
}

export function ArticleReaderModal({
  article,
  onClose,
}: {
  article: NewsArticle;
  onClose: () => void;
}) {
  const [term, setTerm] = useState("");
  const escaped = term.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const parts = escaped ? article.body.split(new RegExp(`(${escaped})`, "gi")) : [article.body];

  return (
    <ModalShell title={article.title} maxWidth="max-w-lg" onClose={onClose}>
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs text-[#5C665E] dark:text-[#96A698]">
            {article.source} · {article.date}
          </span>
          <input
            type="text"
            value={term}
            onChange={(e) => setTerm(e.target.value)}
            placeholder="Highlight keyword..."
            className="px-2.5 py-1 text-xs rounded-lg border border-[#DCE3DD] dark:border-[#263529] bg-white dark:bg-[#121A14] text-[#141A15] dark:text-[#EDF2EE] focus:outline-none focus:ring-2 focus:ring-[#2D5A27]"
          />
        </div>
        <p className="text-sm leading-relaxed text-[#2E3830] dark:text-[#C5D1C7]">
          {parts.map((part, i) =>
            escaped && part.toLowerCase() === term.trim().toLowerCase() ? (
              <mark key={i} className="article-hit">
                {part}
              </mark>
            ) : (
              <React.Fragment key={i}>{part}</React.Fragment>
            )
          )}
        </p>
      </div>
    </ModalShell>
  );
}
