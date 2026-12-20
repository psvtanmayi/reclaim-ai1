export type MaterialId =
  | "PET"
  | "HDPE"
  | "PAPER_CUP"
  | "ALUMINUM"
  | "GLASS"
  | "COMPOSITE"
  | "TEXTILE"
  | "EWASTE";

export type ContaminationTagId =
  | "food_residue"
  | "liquid"
  | "non_recyclable_attachments"
  | "textile_contamination"
  | "e_waste_hazard"
  | "composite_material";

export type CityId = "bengaluru" | "san-francisco" | "tokyo" | "london" | "seoul";

export interface LiveCitySource {
  url: string;
  title?: string;
}

export interface LiveCityLookup {
  query: string;
  cityLabel: string;
  markdown: string;
  sources: LiveCitySource[];
  fetchedAt: number;
}

export type ViewName = "inspect" | "batches" | "impact" | "resources";
export type ResourceSubTab = "ngos" | "rules" | "news";
export type ImpactPeriod = "week" | "month" | "all";
export type TextileCondition = "gently_worn" | "moderate" | "damaged";
export type EwasteCondition = "functional" | "damaged" | "non_functional" | "cables";

export interface MaterialDef {
  id: MaterialId;
  label: string;
  shortCode: string;
  color: string;
  bgLight: string;
  cleanCo2Avoided: number;
  dirtyCo2Emitted: number;
  recoveredKg: number;
  fateDirty: string;
  fateClean: string;
  statNoteDirty: string;
  statNoteClean: string;
}

export interface ContaminationTagDef {
  id: ContaminationTagId;
  label: string;
  penalty: number;
  color: string;
  bgLight: string;
  ngoCat: string;
}

export interface CityMaterialRule {
  curbside: boolean;
  mustRinse: boolean;
  minClean: number;
  capAllowed: boolean;
  summary: string;
}

export interface CitySourceLink {
  label: string;
  url: string;
}

export interface CityDef {
  id: CityId;
  name: string;
  short: string;
  avgContam: number;
  desc: string;
  officialSources: CitySourceLink[];
  rules: Record<MaterialId, CityMaterialRule>;
}

export interface GuidanceItem {
  id: string;
  material: MaterialId;
  tags: ContaminationTagId[];
  minClean: number;
  maxClean: number;
  priority: number;
  title: string;
  icon: "droplets" | "scissors" | "coffee" | "shirt" | "alert-triangle" | "package-x";
  time: string;
  timerSec: number;
  dismissible: boolean;
  actionText: string;
  clearsTags: ContaminationTagId[];
  opensResources?: string;
  body: string;
  variants: Record<CityId, string>;
  impactNote: string;
}

export interface SampleItem {
  id: string;
  name: string;
  material: MaterialId;
  confidence: number;
  tags: ContaminationTagId[];
  subLabel: string;
  textileCondition?: TextileCondition;
  ewasteCondition?: EwasteCondition;
  lux: number;
}

export interface InspectionRecord {
  id: string;
  material: MaterialId;
  cleanliness: number;
  tags: ContaminationTagId[];
  confidence: number;
  city?: CityId;
  committed?: boolean;
  timestamp: number;
}

export interface BatchItem {
  id: string;
  name: string;
  type: "Collection Centre" | "School Project" | "Individual";
  targetCount: number;
  baselineRate: number;
  projectCode: string;
  createdAt: number;
  items: InspectionRecord[];
  checkedActions: number[];
}

export interface NgoItem {
  id: string;
  name: string;
  dist: string;
  categories: string[];
  hours: string;
  rating: string;
  reviews: number;
  address: string;
  phone: string;
  accepts: string;
  cityName?: string;
  website?: string;
  isCustom?: boolean;
}

export interface BagAuditItem {
  id: string;
  material: MaterialId;
  subLabel: string;
  confidence: number;
  tags: ContaminationTagId[];
  observation: string;
  fixSeconds: number;
  fixed: boolean;
}

export interface BagAuditResult {
  items: BagAuditItem[];
  dominoSummary: string;
  rescueSummary: string;
  inferenceMs: number;
  lux: number;
  previewUrl: string | null;
  source: "sample-bag" | "gemini-vision-bag";
}

export interface NewsArticle {
  id: string;
  title: string;
  source: string;
  date: string;
  tag: string;
  teaser: string;
  body: string;
}

export interface CurrentInspection {
  material: MaterialId;
  subLabel: string;
  confidence: number;
  tags: ContaminationTagId[];
  inferenceMs: number;
  lux: number;
  committedClean: boolean | null;
  completedGuidanceIds: string[];
  dismissedGuidanceIds: string[];
  textileCondition: TextileCondition;
  ewasteCondition: EwasteCondition;
  previewUrl: string | null;
  observation: string;
  source: "sample" | "manual" | "gemini-vision";
}

export interface AppState {
  city: CityId;
  darkMode: boolean;
  activeView: ViewName;
  activeResTab: ResourceSubTab;
  impactPeriod: ImpactPeriod;
  scenariosSwapped: boolean;
  activeBatchId: string | null;
  selectedBatchId: string;
  ngoFilter: string;
  savedNgos: string[];
  customNgos: Record<CityId, NgoItem[]>;
  bookmarkedNews: string[];
  completedGuidanceCount: number;
  batches: BatchItem[];
  history: InspectionRecord[];
  liveCityLookup: LiveCityLookup | null;
}
