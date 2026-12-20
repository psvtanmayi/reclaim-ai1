import React, { useState } from "react";
import { Globe, Loader2, MapPin, Search, X } from "lucide-react";
import {
  CITIES,
  MATERIALS,
  NGOS_BY_CITY,
  TOUR_STEPS,
} from "../data/reclaimData";
import type { BatchItem, CityId, MaterialId, NewsArticle, NgoItem } from "../types";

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

export function matchPresetCity(input: string): CityId | null {
  const q = input.trim().toLowerCase();
  if (!q) return null;
  if (
    q.includes("bengaluru") ||
    q.includes("bangalore") ||
    q.includes("blr") ||
    q.includes("indiranagar") ||
    q.includes("koramangala") ||
    q.includes("whitefield") ||
    q.includes("jayanagar") ||
    q.includes("btm") ||
    q.includes("peenya") ||
    /^560\d{3}$/.test(q)
  ) {
    return "bengaluru";
  }
  if (
    q.includes("san francisco") ||
    q === "sf" ||
    q.includes("bay area") ||
    q.includes("recology") ||
    /^941\d{2}$/.test(q)
  ) {
    return "san-francisco";
  }
  if (
    q.includes("tokyo") ||
    q.includes("東京") ||
    q.includes("shinjuku") ||
    q.includes("shibuya") ||
    q.includes("nerima") ||
    q.includes("ginza") ||
    /^1[0-9]{2}-?[0-9]{4}$/.test(q)
  ) {
    return "tokyo";
  }
  if (
    q.includes("london") ||
    q.includes("islington") ||
    q.includes("camden") ||
    q.includes("hackney") ||
    q.includes("enfield") ||
    q.includes("kensington") ||
    /^(n|e|w|s|sw|se|nw|ec|wc)[0-9]{1,2}\b/i.test(q)
  ) {
    return "london";
  }
  if (
    q.includes("seoul") ||
    q.includes("서울") ||
    q.includes("korea") ||
    q.includes("gangnam") ||
    q.includes("mapo") ||
    q.includes("hongdae") ||
    q.includes("itaewon") ||
    q.includes("jongno") ||
    q.includes("yeongdeungpo")
  ) {
    return "seoul";
  }
  return null;
}

export function CityModal({
  currentCity,
  activeLiveCityLabel,
  onSelectCity,
  onLiveSearch,
  onClose,
  onNotify,
}: {
  currentCity: CityId;
  activeLiveCityLabel: string | null;
  onSelectCity: (city: CityId) => void;
  onLiveSearch: (query: string) => Promise<boolean>;
  onClose: () => void;
  onNotify: (msg: string, type?: "success" | "warning" | "error" | "info") => void;
}) {
  const [query, setQuery] = useState("");
  const [searching, setSearching] = useState(false);

  const handleSearch = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const val = query.trim();
    if (!val) {
      onNotify("Enter a city name or postal code", "warning");
      return;
    }
    const preset = matchPresetCity(val);
    if (preset) {
      onSelectCity(preset);
      return;
    }
    setSearching(true);
    const ok = await onLiveSearch(val);
    setSearching(false);
    if (ok) {
      onClose();
    }
  };

  return (
    <ModalShell title="Choose city & local recycling centers" maxWidth="max-w-lg" onClose={onClose}>
      <div className="space-y-4">
        <p className="text-xs text-[#5C665E] dark:text-[#96A698]">
          Select a city with verified drop-offs and municipal sorting rules — or search any city or postal code worldwide for live local centers.
        </p>

        {/* Live Search Form */}
        <form onSubmit={handleSearch} className="flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#5C665E] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="City or PIN/ZIP (e.g., 560038, Mumbai, Berlin, NYC)"
              className="w-full pl-9 pr-3 py-2.5 text-xs rounded-xl border border-[#DCE3DD] dark:border-[#263529] bg-white dark:bg-[#121A14] text-[#141A15] dark:text-[#EDF2EE] focus:outline-none focus:ring-2 focus:ring-[#2D5A27]"
            />
          </div>
          <button
            type="submit"
            disabled={searching}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-semibold rounded-xl bg-[#2D5A27] hover:bg-[#1F421B] text-white whitespace-nowrap disabled:opacity-60"
          >
            {searching ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                Searching...
              </>
            ) : (
              <>
                <Globe className="w-3.5 h-3.5" />
                Search city
              </>
            )}
          </button>
        </form>

        {activeLiveCityLabel && (
          <div className="px-3 py-2 rounded-xl bg-[#E8F3E8] dark:bg-[#1E3321] text-xs text-[#1F421B] dark:text-[#C8E6C9] flex items-center justify-between gap-2">
            <span className="font-medium">
              Live search active: <strong>{activeLiveCityLabel}</strong>
            </span>
          </div>
        )}

        <div className="space-y-2.5">
          {Object.values(CITIES).map((city) => {
            const active = city.id === currentCity && !activeLiveCityLabel;
            const centerNames = (NGOS_BY_CITY[city.id] || [])
              .slice(0, 3)
              .map((n) => n.name)
              .join(" · ");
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
                <div className="flex items-center justify-between gap-2">
                  <div className="font-semibold text-sm text-[#141A15] dark:text-[#EDF2EE] flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-[#2D5A27] dark:text-[#86EFAC]" />
                    {city.name}
                  </div>
                  <span className="text-[11px] font-mono tabular-nums text-[#5C665E] dark:text-[#96A698]">
                    {NGOS_BY_CITY[city.id]?.length || 0} verified hubs
                  </span>
                </div>
                <div className="text-xs text-[#5C665E] dark:text-[#96A698] mt-1">
                  {city.desc}
                </div>
                <div className="text-[11px] font-medium text-[#2D5A27] dark:text-[#86EFAC] mt-1.5 truncate">
                  {centerNames}
                </div>
              </button>
            );
          })}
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


export function AddDropoffModal({
  onAdd,
  onClose,
}: {
  onAdd: (ngo: NgoItem) => void;
  onClose: () => void;
}) {
  const [name, setName] = useState("");
  const [address, setAddress] = useState("");
  const [category, setCategory] = useState("Recyclables");
  const [hours, setHours] = useState("Mon-Sat 9am-6pm");
  const [accepts, setAccepts] = useState("");

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !address.trim()) return;
    onAdd({
      id: `custom-ngo-${Date.now()}`,
      name: name.trim(),
      address: address.trim(),
      dist: "Local",
      categories: [category],
      hours: hours.trim() || "Check locally",
      rating: "5.0",
      reviews: 1,
      phone: "Local entry",
      accepts: accepts.trim() || `Accepts sorted ${category.toLowerCase()} items.`,
      isCustom: true,
    });
  };

  return (
    <ModalShell title="Add your real local drop-off" onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-3.5">
        <p className="text-xs text-[#5C665E] dark:text-[#96A698]">
          Save a real recycling depot, NGO, repair shop, or e-waste bin from your neighborhood.
        </p>
        <div>
          <label className="block text-xs font-medium text-[#5C665E] dark:text-[#96A698] mb-1">
            Organization / location name
          </label>
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full px-3 py-2 rounded-xl border border-[#DCE3DD] dark:border-[#263529] bg-white dark:bg-[#121A14] text-sm"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-[#5C665E] dark:text-[#96A698] mb-1">
            Street address / neighborhood
          </label>
          <input
            type="text"
            required
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            className="w-full px-3 py-2 rounded-xl border border-[#DCE3DD] dark:border-[#263529] bg-white dark:bg-[#121A14] text-sm"
          />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-[#5C665E] dark:text-[#96A698] mb-1">
              Category
            </label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-[#DCE3DD] dark:border-[#263529] bg-white dark:bg-[#121A14] text-sm"
            >
              <option value="Recyclables">Recyclables</option>
              <option value="Textiles">Textiles</option>
              <option value="E-Waste">E-Waste</option>
              <option value="Compost">Compost</option>
              <option value="Repair">Repair</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-[#5C665E] dark:text-[#96A698] mb-1">
              Hours
            </label>
            <input
              type="text"
              value={hours}
              onChange={(e) => setHours(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-[#DCE3DD] dark:border-[#263529] bg-white dark:bg-[#121A14] text-sm"
            />
          </div>
        </div>
        <div>
          <label className="block text-xs font-medium text-[#5C665E] dark:text-[#96A698] mb-1">
            Accepted items
          </label>
          <input
            type="text"
            value={accepts}
            onChange={(e) => setAccepts(e.target.value)}
            className="w-full px-3 py-2 rounded-xl border border-[#DCE3DD] dark:border-[#263529] bg-white dark:bg-[#121A14] text-sm"
          />
        </div>
        <button
          type="submit"
          className="w-full bg-[#2D5A27] hover:bg-[#1F421B] text-white font-semibold text-sm py-2.5 rounded-xl transition-colors"
        >
          Save local drop-off
        </button>
      </form>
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
