import { CITIES, CONTAMINATION_TAGS } from "../data/reclaimData";
import type {
  AppState,
  CityId,
  ContaminationTagId,
  CurrentInspection,
  MaterialId,
} from "../types";

export const STORAGE_KEY = "reclaim_ai_state_v3";

export function calcCleanliness(tags: ContaminationTagId[]): number {
  let score = 100;
  tags.forEach((t) => {
    if (CONTAMINATION_TAGS[t]) {
      score -= CONTAMINATION_TAGS[t].penalty;
    }
  });
  return Math.max(0, Math.min(100, score));
}

export function getConfidenceTier(conf: number): {
  tier: "high" | "moderate" | "low";
  label: string;
  color: string;
} {
  if (conf >= 70) {
    return { tier: "high", label: `High confidence (${conf}%)`, color: "#16A34A" };
  }
  if (conf >= 40) {
    return {
      tier: "moderate",
      label: `Moderate confidence (${conf}%) — verify item`,
      color: "#D97706",
    };
  }
  return {
    tier: "low",
    label: `Low confidence (${conf}%) — retake or select manually`,
    color: "#DC2626",
  };
}

export function evaluateReadiness(
  materialId: MaterialId,
  cleanliness: number,
  tags: ContaminationTagId[],
  cityId: CityId
): {
  status: "ready" | "not_ready" | "info" | "hazard";
  badge: string;
  bg: string;
  text: string;
  message: string;
} {
  const city = CITIES[cityId] || CITIES.bengaluru;
  const rule = city.rules[materialId] || city.rules.PET;
  const hasCap = tags.includes("non_recyclable_attachments");

  if (materialId === "EWASTE") {
    return {
      status: "hazard",
      badge: "HAZARDOUS — DROP-OFF",
      bg: "#B45309",
      text: "#FFFFFF",
      message: rule.summary,
    };
  }
  if (!rule.curbside) {
    return {
      status: "info",
      badge: "DROP-OFF ONLY",
      bg: "#1D4ED8",
      text: "#FFFFFF",
      message: rule.summary,
    };
  }

  const issues: string[] = [];
  if (cleanliness < rule.minClean) {
    issues.push(`cleanliness is ${cleanliness}% (needs >=${rule.minClean}% in ${city.short})`);
  }
  if (hasCap && !rule.capAllowed) {
    issues.push(`caps/lids must be removed in ${city.short}`);
  }

  if (issues.length === 0) {
    return {
      status: "ready",
      badge: "READY FOR BIN",
      bg: "#15803D",
      text: "#FFFFFF",
      message: `Meets ${city.name} curbside recycling requirements.`,
    };
  }
  return {
    status: "not_ready",
    badge: "NOT READY",
    bg: "#D97706",
    text: "#FFFFFF",
    message: `Not ready for ${city.short} curbside: ${issues.join("; ")}. Follow corrective steps below.`,
  };
}

export function createInitialState(): AppState {
  const now = Date.now();
  const seedItems = [
    {
      id: "b-i1",
      material: "PET" as MaterialId,
      cleanliness: 60,
      tags: ["food_residue", "non_recyclable_attachments"] as ContaminationTagId[],
      confidence: 84,
      timestamp: now - 3600000 * 5,
      committed: true,
    },
    {
      id: "b-i2",
      material: "PET" as MaterialId,
      cleanliness: 75,
      tags: ["food_residue"] as ContaminationTagId[],
      confidence: 81,
      timestamp: now - 3600000 * 4.8,
      committed: false,
    },
    {
      id: "b-i3",
      material: "PAPER_CUP" as MaterialId,
      cleanliness: 65,
      tags: ["liquid", "non_recyclable_attachments"] as ContaminationTagId[],
      confidence: 76,
      timestamp: now - 3600000 * 4.5,
      committed: true,
    },
    {
      id: "b-i4",
      material: "ALUMINUM" as MaterialId,
      cleanliness: 100,
      tags: [] as ContaminationTagId[],
      confidence: 92,
      timestamp: now - 3600000 * 4.2,
      committed: false,
    },
    {
      id: "b-i5",
      material: "PET" as MaterialId,
      cleanliness: 100,
      tags: [] as ContaminationTagId[],
      confidence: 89,
      timestamp: now - 3600000 * 4.0,
      committed: false,
    },
    {
      id: "b-i6",
      material: "TEXTILE" as MaterialId,
      cleanliness: 70,
      tags: ["textile_contamination"] as ContaminationTagId[],
      confidence: 78,
      timestamp: now - 3600000 * 3.6,
      committed: false,
    },
    {
      id: "b-i7",
      material: "HDPE" as MaterialId,
      cleanliness: 100,
      tags: [] as ContaminationTagId[],
      confidence: 86,
      timestamp: now - 3600000 * 3.1,
      committed: false,
    },
    {
      id: "b-i8",
      material: "EWASTE" as MaterialId,
      cleanliness: 65,
      tags: ["e_waste_hazard"] as ContaminationTagId[],
      confidence: 88,
      timestamp: now - 3600000 * 2.5,
      committed: true,
    },
    {
      id: "b-i9",
      material: "ALUMINUM" as MaterialId,
      cleanliness: 100,
      tags: [] as ContaminationTagId[],
      confidence: 94,
      timestamp: now - 3600000 * 2.0,
      committed: false,
    },
    {
      id: "b-i10",
      material: "PAPER_CUP" as MaterialId,
      cleanliness: 80,
      tags: ["liquid"] as ContaminationTagId[],
      confidence: 74,
      timestamp: now - 3600000 * 1.4,
      committed: false,
    },
    {
      id: "b-i11",
      material: "PET" as MaterialId,
      cleanliness: 100,
      tags: [] as ContaminationTagId[],
      confidence: 90,
      timestamp: now - 3600000 * 0.9,
      committed: false,
    },
    {
      id: "b-i12",
      material: "GLASS" as MaterialId,
      cleanliness: 100,
      tags: [] as ContaminationTagId[],
      confidence: 83,
      timestamp: now - 3600000 * 0.4,
      committed: false,
    },
  ];

  return {
    city: "bengaluru",
    darkMode: false,
    activeView: "inspect",
    activeResTab: "ngos",
    impactPeriod: "week",
    scenariosSwapped: false,
    activeBatchId: null,
    selectedBatchId: "batch-demo-1",
    ngoFilter: "All",
    savedNgos: ["blr-hasiru-dala"],
    customNgos: {
      bengaluru: [],
      "san-francisco": [],
      tokyo: [],
      london: [],
      seoul: [],
    },
    bookmarkedNews: [],
    completedGuidanceCount: 0,
    batches: [
      {
        id: "batch-demo-1",
        name: "Morning Shift — Demo Batch",
        type: "Collection Centre",
        targetCount: 50,
        baselineRate: 22,
        projectCode: "",
        createdAt: now - 3600000 * 6,
        items: seedItems,
        checkedActions: [],
      },
      {
        id: "batch-school-1",
        name: "Room 302 Cafeteria Audit",
        type: "School Project",
        targetCount: 100,
        baselineRate: 38,
        projectCode: "RCLM-JOJ302",
        createdAt: now - 86400000 * 3,
        items: seedItems.slice(0, 6),
        checkedActions: [],
      },
    ],
    history: seedItems.slice(0, 6).map((item, idx) => ({
      ...item,
      id: `hist-seed-${idx}`,
      city: "bengaluru" as CityId,
    })),
    liveCityLookup: null,
  };
}

export function createDefaultInspection(): CurrentInspection {
  return {
    material: "PET",
    subLabel: "Water / Soda Bottle",
    confidence: 84,
    tags: ["food_residue", "non_recyclable_attachments"],
    inferenceMs: 390,
    lux: 185,
    committedClean: null,
    completedGuidanceIds: [],
    dismissedGuidanceIds: [],
    textileCondition: "moderate",
    ewasteCondition: "damaged",
    previewUrl: null,
    observation: "Sample loaded: translucent PET bottle showing food residue and an attached #5 plastic cap.",
    source: "sample",
  };
}

export function migrateCityId(raw: string | undefined): CityId {
  if (
    raw === "bengaluru" ||
    raw === "san-francisco" ||
    raw === "tokyo" ||
    raw === "london" ||
    raw === "seoul"
  ) {
    return raw;
  }
  if (raw === "city-b") return "san-francisco";
  if (raw === "city-c") return "tokyo";
  return "bengaluru";
}

export function loadState(): AppState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<AppState> & {
        customNgos?: Record<string, AppState["customNgos"]["bengaluru"]>;
      };
      const fallback = createInitialState();
      const rawCustom: Record<string, AppState["customNgos"]["bengaluru"]> =
        parsed.customNgos || {};
      return {
        ...fallback,
        ...parsed,
        city: migrateCityId(parsed.city as string | undefined),
        customNgos: {
          bengaluru: Array.isArray(rawCustom.bengaluru)
            ? rawCustom.bengaluru
            : Array.isArray(rawCustom["city-a"])
            ? rawCustom["city-a"]
            : [],
          "san-francisco": Array.isArray(rawCustom["san-francisco"])
            ? rawCustom["san-francisco"]
            : Array.isArray(rawCustom["city-b"])
            ? rawCustom["city-b"]
            : [],
          tokyo: Array.isArray(rawCustom.tokyo)
            ? rawCustom.tokyo
            : Array.isArray(rawCustom["city-c"])
            ? rawCustom["city-c"]
            : [],
          london: Array.isArray(rawCustom.london) ? rawCustom.london : [],
          seoul: Array.isArray(rawCustom.seoul) ? rawCustom.seoul : [],
        },
        batches: Array.isArray(parsed.batches) ? parsed.batches : fallback.batches,
        history: Array.isArray(parsed.history)
          ? parsed.history.map((h) => ({
              ...h,
              city: migrateCityId(h.city as string | undefined),
            }))
          : fallback.history,
        liveCityLookup: parsed.liveCityLookup || null,
      };
    }
  } catch {
    // Ignore storage parse failure and return default state
  }
  return createInitialState();
}

export function saveState(state: AppState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }
}

export function downloadFile(filename: string, content: string, mime: string): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function downloadCSV(filename: string, rows: Array<Array<string | number>>): void {
  const csv = rows
    .map((r) => r.map((cell) => `"${String(cell ?? "").replace(/"/g, '""')}"`).join(","))
    .join("\n");
  downloadFile(filename, csv, "text/csv;charset=utf-8;");
}

export async function copyToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below
  }
  try {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    document.execCommand("copy");
    ta.remove();
    return true;
  } catch {
    return false;
  }
}
