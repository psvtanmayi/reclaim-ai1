import { useState } from "react";
import { Bookmark, Navigation, Search, Share2 } from "lucide-react";
import {
  CITIES,
  MATERIALS,
  NEWS_BY_CITY,
  NGOS_BY_CITY,
} from "../data/reclaimData";
import type {
  CityId,
  MaterialId,
  NewsArticle,
  NgoItem,
  ResourceSubTab,
} from "../types";
import { copyToClipboard } from "../utils/reclaimEngine";

interface ResourcesViewProps {
  cityId: CityId;
  activeTab: ResourceSubTab;
  ngoFilter: string;
  savedNgos: string[];
  bookmarkedNews: string[];
  onChangeTab: (tab: ResourceSubTab) => void;
  onChangeNgoFilter: (filter: string) => void;
  onToggleSaveNgo: (id: string) => void;
  onToggleBookmarkNews: (id: string) => void;
  onOpenNgoDetail: (ngo: NgoItem) => void;
  onOpenArticle: (article: NewsArticle) => void;
  onNotify: (msg: string, type?: "success" | "warning" | "error" | "info") => void;
}

const NGO_FILTERS = ["All", "Textiles", "E-Waste", "Recyclables", "Compost", "Repair", "Saved"];

export function ResourcesView({
  cityId,
  activeTab,
  ngoFilter,
  savedNgos,
  bookmarkedNews,
  onChangeTab,
  onChangeNgoFilter,
  onToggleSaveNgo,
  onToggleBookmarkNews,
  onOpenNgoDetail,
  onOpenArticle,
  onNotify,
}: ResourcesViewProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const city = CITIES[cityId] || CITIES["city-a"];
  const ngos = NGOS_BY_CITY[cityId] || NGOS_BY_CITY["city-a"];
  const articles = NEWS_BY_CITY[cityId] || NEWS_BY_CITY["city-a"];

  const filteredNgos = ngos.filter((n) => {
    if (ngoFilter === "Saved" && !savedNgos.includes(n.id)) return false;
    if (ngoFilter !== "All" && ngoFilter !== "Saved" && !n.categories.includes(ngoFilter)) {
      return false;
    }
    const q = searchQuery.toLowerCase().trim();
    if (
      q &&
      !(
        n.name.toLowerCase().includes(q) ||
        n.accepts.toLowerCase().includes(q) ||
        n.categories.join(" ").toLowerCase().includes(q)
      )
    ) {
      return false;
    }
    return true;
  });

  const handleCopyRules = async () => {
    const lines = [`RECLAIM AI — ${city.name} Recycling Rules:`];
    (Object.entries(city.rules) as Array<[MaterialId, (typeof city.rules)[MaterialId]]>).forEach(
      ([matId, rule]) => {
        lines.push(`- ${MATERIALS[matId].label}: ${rule.summary}`);
      }
    );
    const ok = await copyToClipboard(lines.join("\n"));
    onNotify(ok ? "City guidelines copied" : "Could not copy guidelines", ok ? "success" : "error");
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-xl sm:text-2xl font-bold text-[#141A15] dark:text-[#EDF2EE]">
            Local resources &amp; rules
          </h1>
          <p className="text-xs sm:text-sm text-[#5C665E] dark:text-[#96A698]">
            Drop-offs, municipal guidelines, and local waste news for{" "}
            <strong className="text-[#2D5A27] dark:text-[#86EFAC]">{city.name}</strong>.
          </p>
        </div>

        <div className="flex items-center gap-1 bg-white dark:bg-[#161F17] border border-[#DCE3DD] dark:border-[#263529] p-1 rounded-xl">
          {(
            [
              ["ngos", "Drop-offs"],
              ["rules", "City rules"],
              ["news", "Waste news"],
            ] as Array<[ResourceSubTab, string]>
          ).map(([tab, label]) => (
            <button
              key={tab}
              type="button"
              onClick={() => onChangeTab(tab)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                activeTab === tab
                  ? "bg-[#2D5A27] text-white"
                  : "text-[#5C665E] dark:text-[#96A698] hover:text-[#141A15] dark:hover:text-white"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Drop-Offs */}
      {activeTab === "ngos" && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-[#5C665E] dark:text-[#96A698] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search drop-offs, textile recyclers, repair cafes..."
                className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-[#DCE3DD] dark:border-[#263529] bg-white dark:bg-[#161F17] text-sm text-[#141A15] dark:text-[#EDF2EE] placeholder:text-[#5C665E] dark:placeholder:text-[#96A698] focus:outline-none focus:ring-2 focus:ring-[#2D5A27]"
              />
            </div>
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
              {NGO_FILTERS.map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => onChangeNgoFilter(f)}
                  className={`shrink-0 px-3 py-2 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap ${
                    ngoFilter === f
                      ? "bg-[#2D5A27] text-white border-[#2D5A27]"
                      : "bg-white dark:bg-[#161F17] text-[#141A15] dark:text-[#EDF2EE] border-[#DCE3DD] dark:border-[#263529] hover:border-[#2D5A27]"
                  }`}
                >
                  {f}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredNgos.map((n) => {
              const saved = savedNgos.includes(n.id);
              const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                `${n.name} ${n.address}`
              )}`;
              return (
                <div
                  key={n.id}
                  className="bg-white dark:bg-[#161F17] rounded-2xl border border-[#DCE3DD] dark:border-[#263529] p-4 flex flex-col justify-between gap-3"
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="font-display font-bold text-sm text-[#141A15] dark:text-[#EDF2EE]">
                          {n.name}
                        </h3>
                        <div className="text-xs text-[#5C665E] dark:text-[#96A698] tabular-nums mt-0.5">
                          {n.dist} · {n.rating} rating ({n.reviews})
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onToggleSaveNgo(n.id)}
                        className={`p-1.5 rounded-lg transition-colors ${
                          saved
                            ? "text-amber-600 bg-amber-50 dark:bg-amber-950/40"
                            : "text-[#5C665E] hover:bg-[#F3F8F3] dark:hover:bg-[#1D2B1F]"
                        }`}
                        aria-label={saved ? "Remove from saved" : "Save drop-off"}
                      >
                        <Bookmark className="w-4 h-4" fill={saved ? "currentColor" : "none"} />
                      </button>
                    </div>
                    <div className="text-xs font-medium text-[#2D5A27] dark:text-[#86EFAC]">
                      {n.categories.join(" · ")}
                    </div>
                    <p className="text-xs text-[#2E3830] dark:text-[#C5D1C7] leading-relaxed">
                      {n.accepts}
                    </p>
                    <div className="text-[11px] text-[#5C665E] dark:text-[#96A698]">
                      Hours: {n.hours}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 pt-3 border-t border-[#E5EAE6] dark:border-[#263529]">
                    <a
                      href={mapsUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex-1 inline-flex items-center justify-center gap-1.5 bg-[#2D5A27] hover:bg-[#1F421B] text-white text-xs font-semibold py-2 rounded-lg transition-colors"
                    >
                      <Navigation className="w-3.5 h-3.5" /> Directions
                    </a>
                    <button
                      type="button"
                      onClick={() => onOpenNgoDetail(n)}
                      className="px-3 py-2 rounded-lg border border-[#DCE3DD] dark:border-[#263529] hover:bg-[#F3F8F3] dark:hover:bg-[#1D2B1F] text-xs font-medium text-[#141A15] dark:text-[#EDF2EE]"
                    >
                      Details
                    </button>
                  </div>
                </div>
              );
            })}
            {filteredNgos.length === 0 && (
              <div className="col-span-full py-10 text-center text-sm text-[#5C665E] dark:text-[#96A698]">
                No matching drop-offs found for this filter.
              </div>
            )}
          </div>
        </div>
      )}

      {/* City Rules */}
      {activeTab === "rules" && (
        <div className="bg-white dark:bg-[#161F17] rounded-2xl border border-[#DCE3DD] dark:border-[#263529] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display font-bold text-base text-[#141A15] dark:text-[#EDF2EE]">
                Recycling guidelines for {city.name}
              </h2>
              <p className="text-xs text-[#5C665E] dark:text-[#96A698]">
                Applied live by the readiness engine on every inspection.
              </p>
            </div>
            <button
              type="button"
              onClick={handleCopyRules}
              className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-2 rounded-lg bg-[#E8F3E8] dark:bg-[#1E3321] text-[#1F421B] dark:text-[#C8E6C9] hover:bg-[#D4E8D4] whitespace-nowrap"
            >
              <Share2 className="w-3.5 h-3.5" /> Copy guidelines
            </button>
          </div>
          <div className="divide-y divide-[#E5EAE6] dark:divide-[#263529]">
            {(Object.entries(city.rules) as Array<[MaterialId, (typeof city.rules)[MaterialId]]>).map(
              ([matId, rule]) => (
                <div
                  key={matId}
                  className="py-3.5 flex flex-wrap items-center justify-between gap-2"
                >
                  <div>
                    <div className="font-semibold text-sm text-[#141A15] dark:text-[#EDF2EE]">
                      {MATERIALS[matId].label}
                    </div>
                    <div className="text-xs text-[#5C665E] dark:text-[#96A698] mt-0.5">
                      {rule.summary}
                    </div>
                  </div>
                  <span
                    className={`text-xs font-semibold whitespace-nowrap ${
                      rule.curbside
                        ? "text-[#166534] dark:text-[#4ADE80]"
                        : "text-[#B45309] dark:text-[#FBBF24]"
                    }`}
                  >
                    {rule.curbside ? "Curbside OK" : "Drop-off only"}
                  </span>
                </div>
              )
            )}
          </div>
        </div>
      )}

      {/* Waste News */}
      {activeTab === "news" && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {articles.map((a) => {
            const saved = bookmarkedNews.includes(a.id);
            return (
              <article
                key={a.id}
                className="bg-white dark:bg-[#161F17] rounded-2xl border border-[#DCE3DD] dark:border-[#263529] p-5 flex flex-col justify-between gap-3"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2 text-xs text-[#5C665E] dark:text-[#96A698]">
                    <span>
                      {a.tag} · {a.source} · {a.date}
                    </span>
                    <button
                      type="button"
                      onClick={() => onToggleBookmarkNews(a.id)}
                      className={`font-medium whitespace-nowrap ${
                        saved ? "text-amber-600" : "hover:text-[#141A15] dark:hover:text-white"
                      }`}
                    >
                      {saved ? "Saved" : "Save"}
                    </button>
                  </div>
                  <h3 className="font-display font-bold text-base text-[#141A15] dark:text-[#EDF2EE] leading-snug">
                    {a.title}
                  </h3>
                  <p className="text-xs sm:text-sm text-[#2E3830] dark:text-[#C5D1C7] leading-relaxed">
                    {a.teaser}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onOpenArticle(a)}
                  className="self-start text-xs font-semibold text-[#2D5A27] dark:text-[#86EFAC] hover:underline"
                >
                  Read article
                </button>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
