import { useCallback, useEffect, useState } from "react";
import { onAuthStateChanged, type User } from "firebase/auth";
import {
  BarChart3,
  Cloud,
  HelpCircle,
  Layers,
  Loader2,
  LogIn,
  LogOut,
  MapPin,
  Moon,
  ScanLine,
  Sun,
} from "lucide-react";
import { BatchesView } from "./components/BatchesView";
import { ImpactView } from "./components/ImpactView";
import { InspectView } from "./components/InspectView";
import { LoginScreen } from "./components/LoginScreen";
import {
  AddDropoffModal,
  ArticleReaderModal,
  CityModal,
  ManualMaterialModal,
  matchPresetCity,
  ModalShell,
  NewBatchModal,
  TourModal,
} from "./components/Modals";
import { ResourcesView } from "./components/ResourcesView";
import { CITIES, CONTAMINATION_TAGS, MATERIALS } from "./data/reclaimData";
import {
  auth,
  deleteInspectionFromCloud,
  ensureAndLoadUserCloudData,
  saveBatchToCloud,
  saveCustomNgoToCloud,
  saveInspectionToCloud,
  signInWithGoogle,
  signOutUser,
  updateBatchActionsInCloud,
  updateUserProfilePrefs,
} from "./firebase";
import type {
  AppState,
  BagAuditItem,
  BatchItem,
  CityId,
  CurrentInspection,
  GuidanceItem,
  InspectionRecord,
  LiveCityLookup,
  MaterialId,
  NewsArticle,
  NgoItem,
  SampleItem,
  ViewName,
} from "./types";
import {
  calcCleanliness,
  createDefaultInspection,
  createInitialState,
  downloadFile,
  evaluateReadiness,
  loadState,
  saveState,
} from "./utils/reclaimEngine";

interface ToastItem {
  id: number;
  msg: string;
  type: "success" | "warning" | "error" | "info";
}

export default function App() {
  const [state, setState] = useState<AppState>(() => loadState());
  const [inspection, setInspection] = useState<CurrentInspection>(() =>
    createDefaultInspection()
  );
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [guestMode, setGuestMode] = useState(false);
  const [cloudLoading, setCloudLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  // Modal states
  const [showCityModal, setShowCityModal] = useState(false);
  const [showManualModal, setShowManualModal] = useState(false);
  const [showNewBatchModal, setShowNewBatchModal] = useState(false);
  const [showTourModal, setShowTourModal] = useState(false);
  const [showAddDropoffModal, setShowAddDropoffModal] = useState(false);
  const [showClearConfirm, setShowClearConfirm] = useState(false);
  const [activeArticle, setActiveArticle] = useState<NewsArticle | null>(null);
  const [activeNgo, setActiveNgo] = useState<NgoItem | null>(null);
  const [activeRecord, setActiveRecord] = useState<InspectionRecord | null>(null);

  // Sync dark mode class on <html>
  useEffect(() => {
    document.documentElement.classList.toggle("dark", state.darkMode);
  }, [state.darkMode]);

  // Persist local cache
  useEffect(() => {
    saveState(state);
  }, [state]);

  // Observe Google Auth state and hydrate cloud data from Firestore
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (nextUser) {
        setGuestMode(false);
        setAuthError(null);
        setCloudLoading(true);
        try {
          const snapshot = await ensureAndLoadUserCloudData(nextUser, loadState());
          setState((prev) => ({
            ...prev,
            city: snapshot.city,
            darkMode: snapshot.darkMode,
            completedGuidanceCount: snapshot.completedGuidanceCount,
            savedNgos: snapshot.savedNgos,
            bookmarkedNews: snapshot.bookmarkedNews,
            batches: snapshot.batches,
            history: snapshot.history,
            customNgos: snapshot.customNgos,
            selectedBatchId: snapshot.batches[0]?.id || "",
            activeBatchId: null,
          }));
        } catch (err) {
          console.error("Failed to load cloud data:", err);
        } finally {
          setCloudLoading(false);
        }
      }
    });
    return unsub;
  }, []);

  const notify = useCallback(
    (msg: string, type: ToastItem["type"] = "success") => {
      const id = Date.now() + Math.floor(Math.random() * 1000);
      setToasts((prev) => [...prev, { id, msg, type }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 3000);
    },
    []
  );

  const city = CITIES[state.city] || CITIES.bengaluru;
  const activeBatch = state.batches.find((b) => b.id === state.activeBatchId) || null;
  const activeBatchContamRate =
    activeBatch && activeBatch.items.length > 0
      ? Math.round(
          (activeBatch.items.filter((i) => i.tags.length > 0).length /
            activeBatch.items.length) *
            100
        )
      : 0;

  const switchView = (view: ViewName) => {
    setState((prev) => ({ ...prev, activeView: view }));
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleGoogleSignIn = async () => {
    setAuthError(null);
    try {
      await signInWithGoogle();
      notify("Signed in with Google — cloud sync active");
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : "Google Sign-In was canceled or blocked.";
      setAuthError(
        msg.includes("popup-closed-by-user")
          ? "Sign-in window closed before completing login."
          : msg
      );
    }
  };

  const handleSignOut = async () => {
    try {
      await signOutUser();
      setGuestMode(false);
      setState(createInitialState());
      notify("Signed out", "info");
    } catch {
      notify("Could not sign out right now", "error");
    }
  };

  const handleSelectCity = (cityId: CityId) => {
    setState((prev) => ({ ...prev, city: cityId, liveCityLookup: null }));
    setShowCityModal(false);
    if (user) {
      void updateUserProfilePrefs(user.uid, { city: cityId }).catch(() =>
        notify("Could not sync city preference", "warning")
      );
    }
    notify(`Switched rules & drop-offs to ${CITIES[cityId].name}`);
  };

  const handleLiveCitySearch = async (query: string): Promise<boolean> => {
    const preset = matchPresetCity(query);
    if (preset) {
      setState((prev) => ({
        ...prev,
        city: preset,
        liveCityLookup: null,
        activeView: "resources",
        activeResTab: "ngos",
      }));
      if (user) {
        void updateUserProfilePrefs(user.uid, { city: preset }).catch(() =>
          notify("Could not sync city preference", "warning")
        );
      }
      notify(`Switched to verified centers & rules for ${CITIES[preset].name}`);
      return true;
    }

    try {
      const resp = await fetch("/api/local-resources", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        notify(data?.error || "Could not look up that city right now", "error");
        return false;
      }
      setState((prev) => ({
        ...prev,
        liveCityLookup: data as LiveCityLookup,
        activeView: "resources",
        activeResTab: "ngos",
      }));
      notify(`Found live map results for ${data.cityLabel || query}`);
      return true;
    } catch {
      notify("Network error searching local centers", "error");
      return false;
    }
  };

  const handleRunSample = (sample: SampleItem) => {
    setInspection({
      material: sample.material,
      subLabel: sample.subLabel,
      confidence: sample.confidence,
      tags: [...sample.tags],
      inferenceMs: Math.floor(220 + Math.random() * 180),
      lux: sample.lux,
      committedClean: null,
      completedGuidanceIds: [],
      dismissedGuidanceIds: [],
      textileCondition: sample.textileCondition || "moderate",
      ewasteCondition: sample.ewasteCondition || "damaged",
      previewUrl: null,
      observation: `Demo sample loaded: ${sample.name}. Upload or capture any photo to run live vision inspection.`,
      source: "sample",
    });
  };

  const handleManualSelect = (matId: MaterialId) => {
    setShowManualModal(false);
    setInspection({
      material: matId,
      subLabel: MATERIALS[matId].label,
      confidence: 95,
      tags: matId === "EWASTE" ? ["e_waste_hazard"] : [],
      inferenceMs: 120,
      lux: 200,
      committedClean: null,
      completedGuidanceIds: [],
      dismissedGuidanceIds: [],
      textileCondition: "moderate",
      ewasteCondition: "damaged",
      previewUrl: null,
      observation: `Manually classified as ${MATERIALS[matId].label}. Tap contamination tags to match item condition.`,
      source: "manual",
    });
    notify(`Selected ${MATERIALS[matId].label}`);
  };

  const handleCompleteGuidance = useCallback(
    (item: GuidanceItem) => {
      let newlyCompleted = false;
      setInspection((prev) => {
        if (prev.completedGuidanceIds.includes(item.id)) return prev;
        newlyCompleted = true;
        return {
          ...prev,
          completedGuidanceIds: [...prev.completedGuidanceIds, item.id],
          tags: prev.tags.filter((t) => !item.clearsTags.includes(t)),
        };
      });

      if (newlyCompleted) {
        const nextCount = state.completedGuidanceCount + 1;
        setState((prev) => ({
          ...prev,
          completedGuidanceCount: prev.completedGuidanceCount + 1,
        }));
        if (user) {
          void updateUserProfilePrefs(user.uid, {
            completedGuidanceCount: nextCount,
          }).catch(() => {});
        }
        notify(`Completed "${item.title}"`);
      }

      if (item.opensResources) {
        setState((prev) => ({
          ...prev,
          ngoFilter: item.opensResources || "All",
          activeResTab: "ngos",
          activeView: "resources",
        }));
      }
    },
    [notify, state.completedGuidanceCount, user]
  );

  const handleSaveInspection = (addToBatch: boolean) => {
    const cleanliness = calcCleanliness(inspection.tags);
    const record: InspectionRecord = {
      id: `insp-${Date.now()}`,
      material: inspection.material,
      cleanliness,
      tags: [...inspection.tags],
      confidence: inspection.confidence,
      city: state.city,
      committed: inspection.committedClean === true,
      timestamp: Date.now(),
    };

    if (addToBatch) {
      const targetId = state.activeBatchId || state.selectedBatchId || state.batches[0]?.id;
      if (!targetId) {
        setShowNewBatchModal(true);
        notify("Create a batch first to log items", "warning");
        return;
      }
      const targetBatch = state.batches.find((b) => b.id === targetId);
      setState((prev) => ({
        ...prev,
        history: [record, ...prev.history],
        activeBatchId: targetId,
        selectedBatchId: targetId,
        batches: prev.batches.map((b) =>
          b.id === targetId ? { ...b, items: [record, ...b.items] } : b
        ),
      }));
      notify(
        `Logged ${MATERIALS[record.material].label} to "${targetBatch?.name || "Batch"}"`
      );
      if (user) {
        void saveInspectionToCloud(user.uid, record, targetId).catch(() =>
          notify("Saved locally; cloud sync failed", "warning")
        );
      }
    } else {
      setState((prev) => ({ ...prev, history: [record, ...prev.history] }));
      notify(`Saved ${MATERIALS[record.material].label} (${cleanliness}% clean)`);
      if (user) {
        void saveInspectionToCloud(user.uid, record, null).catch(() =>
          notify("Saved locally; cloud sync failed", "warning")
        );
      }
    }
  };

  const handleLogBagToBatch = (bagItems: BagAuditItem[]) => {
    const targetId = state.activeBatchId || state.selectedBatchId || state.batches[0]?.id;
    if (!targetId) {
      setShowNewBatchModal(true);
      notify("Create a batch first to log this bag", "warning");
      return;
    }
    const now = Date.now();
    const newRecords: InspectionRecord[] = bagItems.map((it, idx) => {
      const effectiveTags = it.fixed ? [] : it.tags;
      return {
        id: `bagrec-${now}-${idx}`,
        material: it.material,
        cleanliness: calcCleanliness(effectiveTags),
        tags: [...effectiveTags],
        confidence: it.confidence,
        city: state.city,
        committed: it.fixed,
        timestamp: now - idx * 1000,
      };
    });
    setState((prev) => ({
      ...prev,
      history: [...newRecords, ...prev.history],
      activeBatchId: targetId,
      selectedBatchId: targetId,
      activeView: "batches",
      batches: prev.batches.map((b) =>
        b.id === targetId ? { ...b, items: [...newRecords, ...b.items] } : b
      ),
    }));
    if (user) {
      void Promise.all(
        newRecords.map((rec) => saveInspectionToCloud(user.uid, rec, targetId))
      ).catch(() => notify("Logged locally; cloud sync failed", "warning"));
    }
    notify(`Logged all ${newRecords.length} bag items to batch`);
  };

  const handleAddDropoff = (ngo: NgoItem) => {
    const withCity: NgoItem = { ...ngo, cityName: city.name };
    const nextSaved = [ngo.id, ...state.savedNgos];
    setState((prev) => ({
      ...prev,
      customNgos: {
        ...prev.customNgos,
        [prev.city]: [withCity, ...(prev.customNgos[prev.city] || [])],
      },
      savedNgos: nextSaved,
    }));
    if (user) {
      void saveCustomNgoToCloud(user.uid, state.city, withCity).catch(() =>
        notify("Added locally; cloud sync failed", "warning")
      );
      void updateUserProfilePrefs(user.uid, { savedNgos: nextSaved }).catch(() => {});
    }
    setShowAddDropoffModal(false);
    notify(`Added "${ngo.name}" to ${city.short}`);
  };

  const handleCreateBatch = (batch: BatchItem) => {
    setState((prev) => ({
      ...prev,
      batches: [batch, ...prev.batches],
      selectedBatchId: batch.id,
      activeBatchId: batch.id,
      activeView: "inspect",
    }));
    if (user) {
      void saveBatchToCloud(user.uid, batch).catch(() =>
        notify("Created locally; cloud sync failed", "warning")
      );
    }
    setShowNewBatchModal(false);
    notify(
      batch.projectCode
        ? `Created class project. Join code: ${batch.projectCode}`
        : `Started batch "${batch.name}"`
    );
  };

  const handleRestoreJson = (file: File) => {
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const parsed = JSON.parse(String(ev.target?.result || "")) as Partial<AppState>;
        if (!parsed || !Array.isArray(parsed.batches)) throw new Error("Invalid");
        setState({
          ...createInitialState(),
          ...parsed,
          batches: parsed.batches,
          history: Array.isArray(parsed.history) ? parsed.history : [],
        });
        notify("Backup restored");
      } catch {
        notify("Invalid backup JSON file", "error");
      }
    };
    reader.readAsText(file);
  };

  const navItems: Array<{ id: ViewName; label: string; icon: typeof ScanLine }> = [
    { id: "inspect", label: "Inspect", icon: ScanLine },
    { id: "batches", label: "Batches", icon: Layers },
    { id: "impact", label: "Impact", icon: BarChart3 },
    { id: "resources", label: "Resources", icon: MapPin },
  ];

  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F4F6F4] dark:bg-[#0D130E] text-[#141A15] dark:text-[#EDF2EE]">
        <div className="flex items-center gap-2 text-sm font-medium text-[#5C665E] dark:text-[#96A698]">
          <Loader2 className="w-4 h-4 animate-spin text-[#2D5A27]" />
          Loading RECLAIM AI...
        </div>
      </div>
    );
  }

  if (!user && !guestMode) {
    return (
      <LoginScreen
        onGoogleSignIn={handleGoogleSignIn}
        onContinueAsGuest={() => setGuestMode(true)}
        authError={authError}
      />
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#F4F6F4] dark:bg-[#0D130E] text-[#141A15] dark:text-[#EDF2EE] transition-colors">
      {/* 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 bg-[#1B3B18] text-white border-b border-white/10 no-print">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line brand wordmark */}
          <button
            type="button"
            onClick={() => switchView("inspect")}
            className="font-display font-extrabold text-base sm:text-lg tracking-tight whitespace-nowrap shrink-0 hover:text-[#C8E6C9] transition-colors"
          >
            RECLAIM AI
          </button>

          {/* Zone 2: Clean single-line text nav links */}
          <nav
            className="hidden md:flex items-center gap-6 text-sm font-medium"
            aria-label="Main navigation"
          >
            {navItems.map((item) => {
              const active = state.activeView === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => switchView(item.id)}
                  className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? "border-[#86EFAC] text-white font-semibold"
                      : "border-transparent text-white/80 hover:text-white"
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: 1 primary action */}
          <button
            type="button"
            onClick={() => setShowCityModal(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 border border-white/20 text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
          >
            <MapPin className="w-3.5 h-3.5 text-[#86EFAC]" />
            <span>{state.liveCityLookup ? state.liveCityLookup.cityLabel : city.name}</span>
          </button>
        </div>
      </header>

      {/* Workspace Utility Strip (below header, keeps top bar clean) */}
      <div className="border-b border-[#DCE3DD] dark:border-[#263529] bg-white/80 dark:bg-[#121A14]/80 no-print">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-2 text-[#5C665E] dark:text-[#96A698]">
            {activeBatch ? (
              <>
                <span className="font-semibold text-[#166534] dark:text-[#4ADE80]">
                  Active batch: {activeBatch.name}
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">
                  {activeBatch.items.length}/{activeBatch.targetCount}
                </span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">Contamination {activeBatchContamRate}%</span>
                <button
                  type="button"
                  onClick={() => {
                    setState((prev) => ({
                      ...prev,
                      selectedBatchId: activeBatch.id,
                      activeView: "batches",
                    }));
                  }}
                  className="ml-1 font-semibold text-[#2D5A27] dark:text-[#86EFAC] hover:underline whitespace-nowrap"
                >
                  View report
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setState((prev) => ({ ...prev, activeBatchId: null }));
                    notify("Exited active batch", "info");
                  }}
                  className="text-[#5C665E] dark:text-[#96A698] hover:text-[#141A15] dark:hover:text-white whitespace-nowrap"
                >
                  Exit
                </button>
              </>
            ) : (
              <span>
                Inspect waste quality, apply {city.short} rules, and log clean recovery.
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {user ? (
              <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-lg border border-[#DCE3DD] dark:border-[#263529] bg-white dark:bg-[#161F17]">
                {user.photoURL ? (
                  <img
                    src={user.photoURL}
                    alt={user.displayName || "Account"}
                    className="w-4 h-4 rounded-full object-cover"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <Cloud className="w-3.5 h-3.5 text-[#16A34A]" />
                )}
                <span className="font-medium text-[#141A15] dark:text-[#EDF2EE] max-w-[120px] truncate">
                  {cloudLoading ? "Syncing..." : user.displayName?.split(" ")[0] || "Synced"}
                </span>
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="text-[#5C665E] hover:text-[#141A15] dark:hover:text-white inline-flex items-center gap-0.5 pl-1 border-l border-[#E5EAE6] dark:border-[#263529]"
                  aria-label="Sign out"
                >
                  <LogOut className="w-3 h-3" />
                  Sign out
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setGuestMode(false)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#E8F3E8] dark:bg-[#1E3321] text-[#1F421B] dark:text-[#C8E6C9] font-semibold whitespace-nowrap hover:bg-[#D4E8D4]"
              >
                <LogIn className="w-3.5 h-3.5" />
                Sign in to sync
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowTourModal(true)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-[#DCE3DD] dark:border-[#263529] hover:bg-[#F3F8F3] dark:hover:bg-[#1D2B1F] text-[#141A15] dark:text-[#EDF2EE] font-medium whitespace-nowrap"
            >
              <HelpCircle className="w-3.5 h-3.5" />
              Guide
            </button>
            <button
              type="button"
              onClick={() => {
                const nextDark = !state.darkMode;
                setState((prev) => ({ ...prev, darkMode: nextDark }));
                if (user) {
                  void updateUserProfilePrefs(user.uid, { darkMode: nextDark }).catch(() => {});
                }
              }}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-[#DCE3DD] dark:border-[#263529] hover:bg-[#F3F8F3] dark:hover:bg-[#1D2B1F] text-[#141A15] dark:text-[#EDF2EE] font-medium whitespace-nowrap"
              aria-label="Toggle dark mode"
            >
              {state.darkMode ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
              {state.darkMode ? "Light" : "Dark"}
            </button>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 pt-5 pb-24 md:pb-12">
        {state.activeView === "inspect" && (
          <InspectView
            cityId={state.city}
            inspection={inspection}
            scenariosSwapped={state.scenariosSwapped}
            onUpdateInspection={setInspection}
            onRunSample={handleRunSample}
            onOpenManual={() => setShowManualModal(true)}
            onOpenRules={() => {
              setState((prev) => ({ ...prev, activeResTab: "rules", activeView: "resources" }));
            }}
            onFindDropoff={(cat) => {
              setState((prev) => ({
                ...prev,
                ngoFilter: cat,
                activeResTab: "ngos",
                activeView: "resources",
              }));
            }}
            onSaveInspection={handleSaveInspection}
            onLogBagToBatch={handleLogBagToBatch}
            onCompleteGuidance={handleCompleteGuidance}
            onSwapScenarios={() =>
              setState((prev) => ({ ...prev, scenariosSwapped: !prev.scenariosSwapped }))
            }
            onNotify={notify}
          />
        )}

        {state.activeView === "batches" && (
          <BatchesView
            cityId={state.city}
            darkMode={state.darkMode}
            batches={state.batches}
            selectedBatchId={state.selectedBatchId}
            onSelectBatch={(id) => setState((prev) => ({ ...prev, selectedBatchId: id }))}
            onOpenNewBatch={() => setShowNewBatchModal(true)}
            onInspectIntoBatch={(id) => {
              setState((prev) => ({ ...prev, activeBatchId: id, activeView: "inspect" }));
            }}
            onToggleAction={(batchId, idx) => {
              const target = state.batches.find((b) => b.id === batchId);
              if (!target) return;
              const exists = target.checkedActions.includes(idx);
              const nextActions = exists
                ? target.checkedActions.filter((x) => x !== idx)
                : [...target.checkedActions, idx];
              setState((prev) => ({
                ...prev,
                batches: prev.batches.map((b) =>
                  b.id === batchId ? { ...b, checkedActions: nextActions } : b
                ),
              }));
              if (user) {
                void updateBatchActionsInCloud(user.uid, batchId, nextActions).catch(() => {});
              }
            }}
            onMarkAllActions={(batchId) => {
              const nextActions = [0, 1, 2];
              setState((prev) => ({
                ...prev,
                batches: prev.batches.map((b) =>
                  b.id === batchId ? { ...b, checkedActions: nextActions } : b
                ),
              }));
              if (user) {
                void updateBatchActionsInCloud(user.uid, batchId, nextActions).catch(() => {});
              }
              notify("All checklist actions marked done");
            }}
            onOpenRecommendedNgo={(category) => {
              setState((prev) => ({
                ...prev,
                ngoFilter: category,
                activeResTab: "ngos",
                activeView: "resources",
              }));
            }}
            onNotify={notify}
          />
        )}

        {state.activeView === "impact" && (
          <ImpactView
            cityId={state.city}
            darkMode={state.darkMode}
            period={state.impactPeriod}
            history={state.history}
            completedGuidanceCount={state.completedGuidanceCount}
            onChangePeriod={(p) => setState((prev) => ({ ...prev, impactPeriod: p }))}
            onViewRecord={setActiveRecord}
            onDeleteRecord={(id) => {
              setState((prev) => ({
                ...prev,
                history: prev.history.filter((h) => h.id !== id),
              }));
              if (user) {
                void deleteInspectionFromCloud(user.uid, id).catch(() => {});
              }
              notify("Inspection deleted", "info");
            }}
            onClearHistory={() => setShowClearConfirm(true)}
            onBackupJson={() => {
              downloadFile(
                "reclaim-ai-backup.json",
                JSON.stringify(state, null, 2),
                "application/json"
              );
              notify("Backup JSON downloaded");
            }}
            onRestoreJson={handleRestoreJson}
            onNotify={notify}
          />
        )}

        {state.activeView === "resources" && (
          <ResourcesView
            cityId={state.city}
            activeTab={state.activeResTab}
            ngoFilter={state.ngoFilter}
            savedNgos={state.savedNgos}
            customNgos={state.customNgos[state.city] || []}
            bookmarkedNews={state.bookmarkedNews}
            liveCityLookup={state.liveCityLookup}
            onChangeTab={(tab) => setState((prev) => ({ ...prev, activeResTab: tab }))}
            onLiveSearch={handleLiveCitySearch}
            onClearLiveSearch={() => setState((prev) => ({ ...prev, liveCityLookup: null }))}
            onChangeNgoFilter={(f) => setState((prev) => ({ ...prev, ngoFilter: f }))}
            onToggleSaveNgo={(id) => {
              const exists = state.savedNgos.includes(id);
              const nextSaved = exists
                ? state.savedNgos.filter((x) => x !== id)
                : [...state.savedNgos, id];
              notify(exists ? "Removed from saved" : "Saved drop-off", exists ? "info" : "success");
              setState((prev) => ({ ...prev, savedNgos: nextSaved }));
              if (user) {
                void updateUserProfilePrefs(user.uid, { savedNgos: nextSaved }).catch(() => {});
              }
            }}
            onOpenAddDropoff={() => setShowAddDropoffModal(true)}
            onToggleBookmarkNews={(id) => {
              const exists = state.bookmarkedNews.includes(id);
              const nextBookmarks = exists
                ? state.bookmarkedNews.filter((x) => x !== id)
                : [...state.bookmarkedNews, id];
              setState((prev) => ({ ...prev, bookmarkedNews: nextBookmarks }));
              if (user) {
                void updateUserProfilePrefs(user.uid, {
                  bookmarkedNews: nextBookmarks,
                }).catch(() => {});
              }
            }}
            onOpenNgoDetail={setActiveNgo}
            onOpenArticle={setActiveArticle}
            onNotify={notify}
          />
        )}
      </main>

      {/* Mobile Bottom Navigation */}
      <nav
        className="md:hidden fixed bottom-0 left-0 right-0 z-30 bg-white dark:bg-[#161F17] border-t border-[#DCE3DD] dark:border-[#263529] px-2 py-1.5 flex items-center justify-around no-print"
        aria-label="Mobile navigation"
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = state.activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => switchView(item.id)}
              className={`flex flex-col items-center gap-0.5 px-3 py-1 rounded-xl text-[11px] font-semibold min-w-[64px] transition-colors ${
                active
                  ? "text-[#1F421B] dark:text-[#86EFAC] bg-[#E8F3E8] dark:bg-[#1E3321]"
                  : "text-[#5C665E] dark:text-[#96A698]"
              }`}
            >
              <Icon className="w-5 h-5" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Modals */}
      {showCityModal && (
        <CityModal
          currentCity={state.city}
          activeLiveCityLabel={state.liveCityLookup?.cityLabel || null}
          onSelectCity={handleSelectCity}
          onLiveSearch={handleLiveCitySearch}
          onClose={() => setShowCityModal(false)}
          onNotify={notify}
        />
      )}

      {showManualModal && (
        <ManualMaterialModal
          onSelect={handleManualSelect}
          onClose={() => setShowManualModal(false)}
        />
      )}

      {showNewBatchModal && (
        <NewBatchModal
          onCreate={handleCreateBatch}
          onClose={() => setShowNewBatchModal(false)}
        />
      )}

      {showTourModal && <TourModal onClose={() => setShowTourModal(false)} />}

      {showAddDropoffModal && (
        <AddDropoffModal
          onAdd={handleAddDropoff}
          onClose={() => setShowAddDropoffModal(false)}
        />
      )}

      {activeArticle && (
        <ArticleReaderModal
          article={activeArticle}
          onClose={() => setActiveArticle(null)}
        />
      )}

      {activeNgo && (
        <ModalShell title={activeNgo.name} onClose={() => setActiveNgo(null)}>
          <div className="space-y-2.5 text-sm">
            <p>
              <strong>City / Area:</strong> {activeNgo.dist} · {activeNgo.cityName || city.name}
            </p>
            <p>
              <strong>Address:</strong> {activeNgo.address}
            </p>
            <p>
              <strong>Contact:</strong> {activeNgo.phone}
            </p>
            <p>
              <strong>Hours:</strong> {activeNgo.hours}
            </p>
            <p>
              <strong>Accepted items:</strong> {activeNgo.accepts}
            </p>
            {activeNgo.website && (
              <p>
                <strong>Official website:</strong>{" "}
                <a
                  href={activeNgo.website}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[#2D5A27] dark:text-[#86EFAC] underline"
                >
                  {activeNgo.website}
                </a>
              </p>
            )}
          </div>
        </ModalShell>
      )}

      {activeRecord && (
        <ModalShell
          title={`Inspection — ${MATERIALS[activeRecord.material]?.label || activeRecord.material}`}
          onClose={() => setActiveRecord(null)}
        >
          {(() => {
            const rd = evaluateReadiness(
              activeRecord.material,
              activeRecord.cleanliness,
              activeRecord.tags,
              activeRecord.city || state.city
            );
            return (
              <div className="space-y-2.5 text-sm">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold">
                    {MATERIALS[activeRecord.material]?.label || activeRecord.material}
                  </span>
                  <span
                    className="px-2.5 py-0.5 rounded-md text-xs font-semibold"
                    style={{ backgroundColor: rd.bg, color: rd.text }}
                  >
                    {rd.badge}
                  </span>
                </div>
                <p>
                  <strong>Cleanliness:</strong>{" "}
                  <span className="font-mono tabular-nums">{activeRecord.cleanliness}%</span>
                </p>
                <p>
                  <strong>Confidence:</strong>{" "}
                  <span className="font-mono tabular-nums">{activeRecord.confidence}%</span>
                </p>
                <p>
                  <strong>Issues:</strong>{" "}
                  {activeRecord.tags.length > 0
                    ? activeRecord.tags
                        .map((t) => CONTAMINATION_TAGS[t]?.label || t)
                        .join(", ")
                    : "None"}
                </p>
                <p>
                  <strong>City rules:</strong>{" "}
                  {(CITIES[activeRecord.city || state.city] || CITIES.bengaluru).name}
                </p>
                <p className="text-xs text-[#5C665E] dark:text-[#96A698] pt-2 border-t border-[#E5EAE6] dark:border-[#263529]">
                  {rd.message}
                </p>
              </div>
            );
          })()}
        </ModalShell>
      )}

      {showClearConfirm && (
        <ModalShell
          title="Clear local inspection history?"
          onClose={() => setShowClearConfirm(false)}
          footer={
            <>
              <button
                type="button"
                onClick={() => setShowClearConfirm(false)}
                className="px-3.5 py-2 rounded-lg border border-[#DCE3DD] dark:border-[#263529] text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  setState((prev) => ({ ...prev, history: [] }));
                  setShowClearConfirm(false);
                  notify("Inspection history cleared", "info");
                }}
                className="px-3.5 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold"
              >
                Delete all
              </button>
            </>
          }
        >
          <p className="text-sm text-[#2E3830] dark:text-[#C5D1C7]">
            This removes all saved inspection records from your browser storage. Your batches remain intact.
          </p>
        </ModalShell>
      )}

      {/* Toasts */}
      <div className="fixed top-20 right-4 z-50 space-y-2 pointer-events-none no-print">
        {toasts.map((t) => {
          const style =
            t.type === "error"
              ? "bg-red-700 text-white"
              : t.type === "warning"
              ? "bg-amber-400 text-[#141A15]"
              : t.type === "info"
              ? "bg-slate-800 text-white"
              : "bg-[#1B3B18] text-white";
          return (
            <div
              key={t.id}
              className={`px-4 py-2.5 rounded-xl shadow-lg text-xs sm:text-sm font-semibold ${style}`}
            >
              {t.msg}
            </div>
          );
        })}
      </div>
    </div>
  );
}
