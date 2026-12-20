import React, { useEffect, useRef, useState } from "react";
import {
  Activity,
  AlertTriangle,
  Aperture,
  ArrowLeftRight,
  Camera,
  Check,
  CheckCircle2,
  Coffee,
  Cpu,
  Droplets,
  Info,
  Layers,
  Navigation,
  PackageX,
  RotateCcw,
  Scissors,
  Shirt,
  Sparkles,
  Sun,
  Timer,
  Upload,
  X,
  Zap,
} from "lucide-react";
import {
  CITIES,
  CONTAMINATION_TAGS,
  GUIDANCE_LIBRARY,
  MATERIALS,
  SAMPLE_ITEMS,
} from "../data/reclaimData";
import type {
  CityId,
  ContaminationTagId,
  CurrentInspection,
  EwasteCondition,
  GuidanceItem,
  SampleItem,
} from "../types";
import {
  calcCleanliness,
  evaluateReadiness,
  getConfidenceTier,
} from "../utils/reclaimEngine";
import { SampleIllustration } from "./SampleIllustration";

interface InspectViewProps {
  cityId: CityId;
  inspection: CurrentInspection;
  scenariosSwapped: boolean;
  onUpdateInspection: (updater: (prev: CurrentInspection) => CurrentInspection) => void;
  onRunSample: (sample: SampleItem) => void;
  onOpenManual: () => void;
  onOpenRules: () => void;
  onFindDropoff: (category: string) => void;
  onSaveInspection: (addToBatch: boolean) => void;
  onCompleteGuidance: (item: GuidanceItem) => void;
  onSwapScenarios: () => void;
  onNotify: (msg: string, type?: "success" | "warning" | "error" | "info") => void;
}

function GuidanceIcon({ icon }: { icon: GuidanceItem["icon"] }) {
  switch (icon) {
    case "droplets":
      return <Droplets className="w-4 h-4" />;
    case "scissors":
      return <Scissors className="w-4 h-4" />;
    case "coffee":
      return <Coffee className="w-4 h-4" />;
    case "shirt":
      return <Shirt className="w-4 h-4" />;
    case "alert-triangle":
      return <AlertTriangle className="w-4 h-4" />;
    case "package-x":
    default:
      return <PackageX className="w-4 h-4" />;
  }
}

export function InspectView({
  cityId,
  inspection,
  scenariosSwapped,
  onUpdateInspection,
  onRunSample,
  onOpenManual,
  onOpenRules,
  onFindDropoff,
  onSaveInspection,
  onCompleteGuidance,
  onSwapScenarios,
  onNotify,
}: InspectViewProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const autoScanIntervalRef = useRef<number | null>(null);
  const inFlightRef = useRef(false);

  const [cameraActive, setCameraActive] = useState(false);
  const [flashOn, setFlashOn] = useState(false);
  const [autoScanOn, setAutoScanOn] = useState(false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);
  const [timerRemaining, setTimerRemaining] = useState<Record<string, number>>({});

  const city = CITIES[cityId] || CITIES["city-a"];
  const material = MATERIALS[inspection.material] || MATERIALS.PET;
  const cleanliness = calcCleanliness(inspection.tags);
  const isClean = cleanliness >= 70;
  const confInfo = getConfidenceTier(inspection.confidence);
  const readiness = evaluateReadiness(
    inspection.material,
    cleanliness,
    inspection.tags,
    cityId
  );

  // Stop camera and timers cleanly on unmount
  useEffect(() => {
    return () => {
      if (autoScanIntervalRef.current) {
        window.clearInterval(autoScanIntervalRef.current);
      }
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  // Active countdown timer tick
  useEffect(() => {
    const activeIds = Object.keys(timerRemaining);
    if (activeIds.length === 0) return;

    const interval = window.setInterval(() => {
      setTimerRemaining((prev) => {
        const next: Record<string, number> = {};
        const finished: string[] = [];
        Object.entries(prev).forEach(([id, sec]) => {
          if (sec <= 1) {
            finished.push(id);
          } else {
            next[id] = sec - 1;
          }
        });
        if (finished.length > 0) {
          finished.forEach((fid) => {
            const g = GUIDANCE_LIBRARY.find((x) => x.id === fid);
            if (g) onCompleteGuidance(g);
          });
        }
        return next;
      });
    }, 1000);

    return () => window.clearInterval(interval);
  }, [timerRemaining, onCompleteGuidance]);

  const stopCamera = () => {
    if (autoScanIntervalRef.current) {
      window.clearInterval(autoScanIntervalRef.current);
      autoScanIntervalRef.current = null;
    }
    setAutoScanOn(false);
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
  };

  const startCamera = async () => {
    if (cameraActive) {
      stopCamera();
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      onNotify("Live camera unavailable here. Use Upload Photo or Quick Samples.", "warning");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment" },
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => {});
      }
      setCameraActive(true);
      setApiError(null);
    } catch {
      onNotify("Camera permission denied. Use Upload Photo or Quick Samples.", "warning");
    }
  };

  const toggleFlash = () => {
    const next = !flashOn;
    setFlashOn(next);
    if (streamRef.current) {
      const track = streamRef.current.getVideoTracks()[0];
      if (track && "applyConstraints" in track) {
        track
          .applyConstraints({ advanced: [{ torch: next } as MediaTrackConstraintSet] })
          .catch(() => {});
      }
    }
    if (next && inspection.lux < 100) {
      onUpdateInspection((prev) => ({ ...prev, lux: Math.max(prev.lux + 120, 180) }));
      onNotify("Fill flash enabled — lighting adjusted");
    }
  };

  const estimateLuxFromCanvas = (ctx: CanvasRenderingContext2D, width: number, height: number): number => {
    try {
      const pixels = ctx.getImageData(0, 0, width, height).data;
      let lumSum = 0;
      const step = 16;
      let count = 0;
      for (let i = 0; i < pixels.length; i += 4 * step) {
        lumSum += 0.299 * pixels[i] + 0.587 * pixels[i + 1] + 0.114 * pixels[i + 2];
        count++;
      }
      return Math.round((lumSum / Math.max(1, count)) * 1.45);
    } catch {
      return 185;
    }
  };

  const inspectImageViaApi = async (dataUrl: string, mimeType: string, estimatedLux: number) => {
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    setIsAnalyzing(true);
    setApiError(null);

    try {
      const res = await fetch("/api/inspect", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          imageBase64: dataUrl,
          mimeType,
          cityName: city.name,
          estimatedLux,
        }),
      });
      const payload = (await res.json()) as {
        error?: string;
        material?: CurrentInspection["material"];
        subLabel?: string;
        confidence?: number;
        tags?: ContaminationTagId[];
        observation?: string;
        textileCondition?: CurrentInspection["textileCondition"];
        ewasteCondition?: EwaseteSafe;
        inferenceMs?: number;
      };

      if (!res.ok) {
        const errMsg = payload.error || "Inspection request failed.";
        setApiError(errMsg);
        onNotify(errMsg, "error");
        return;
      }

      const finalLux = flashOn ? Math.max(estimatedLux + 110, 180) : estimatedLux;
      setTimerRemaining({});
      onUpdateInspection(() => ({
        material: payload.material || "PET",
        subLabel: payload.subLabel || "Inspected Waste Item",
        confidence: typeof payload.confidence === "number" ? payload.confidence : 78,
        tags: Array.isArray(payload.tags) ? payload.tags : [],
        inferenceMs: typeof payload.inferenceMs === "number" ? payload.inferenceMs : 450,
        lux: finalLux,
        committedClean: null,
        completedGuidanceIds: [],
        dismissedGuidanceIds: [],
        textileCondition: payload.textileCondition || "moderate",
        ewasteCondition: (payload.ewasteCondition as EwasteCondition) || "damaged",
        previewUrl: dataUrl,
        observation: payload.observation || "Visual inspection completed.",
        source: "gemini-vision",
      }));
      onNotify(`Inspected: ${MATERIALS[payload.material || "PET"].label}`);
    } catch {
      const msg = "Could not reach inspection server. Check connection or try Quick Test Samples.";
      setApiError(msg);
      onNotify(msg, "error");
    } finally {
      inFlightRef.current = false;
      setIsAnalyzing(false);
    }
  };

  type EwaseteSafe = EwasteCondition | undefined;

  const captureFromVideo = (keepCameraRunning = false) => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas || video.readyState < 2) {
      onNotify("Camera stream is still warming up.", "warning");
      return;
    }
    const maxDim = 640;
    const scale = Math.min(1, maxDim / Math.max(video.videoWidth || 640, video.videoHeight || 480));
    const w = Math.max(224, Math.round((video.videoWidth || 640) * scale));
    const h = Math.max(224, Math.round((video.videoHeight || 480) * scale));
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, w, h);
    const estLux = estimateLuxFromCanvas(ctx, w, h);
    const dataUrl = canvas.toDataURL("image/jpeg", 0.82);
    if (!keepCameraRunning) stopCamera();
    void inspectImageViaApi(dataUrl, "image/jpeg", estLux);
  };

  const toggleAutoScan = () => {
    if (autoScanOn) {
      if (autoScanIntervalRef.current) {
        window.clearInterval(autoScanIntervalRef.current);
        autoScanIntervalRef.current = null;
      }
      setAutoScanOn(false);
      onNotify("Auto-scan paused", "info");
      return;
    }
    if (!cameraActive) {
      onNotify("Start Live Camera first to enable continuous auto-scan.", "warning");
      return;
    }
    setAutoScanOn(true);
    onNotify("Auto-scan active (inspecting every 4s)");
    captureFromVideo(true);
    autoScanIntervalRef.current = window.setInterval(() => {
      if (!inFlightRef.current && videoRef.current && videoRef.current.readyState >= 2) {
        captureFromVideo(true);
      }
    }, 4000);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    stopCamera();

    const reader = new FileReader();
    reader.onload = (ev) => {
      const resultUrl = typeof ev.target?.result === "string" ? ev.target.result : "";
      if (!resultUrl) return;
      const img = new Image();
      img.onload = () => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const maxDim = 800;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const w = Math.max(120, Math.round(img.width * scale));
        const h = Math.max(120, Math.round(img.height * scale));
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, w, h);
        const estLux = estimateLuxFromCanvas(ctx, w, h);
        const compressedUrl = canvas.toDataURL("image/jpeg", 0.85);
        void inspectImageViaApi(compressedUrl, "image/jpeg", estLux);
      };
      img.src = resultUrl;
    };
    reader.readAsDataURL(file);
  };

  const toggleTag = (tagId: ContaminationTagId) => {
    onUpdateInspection((prev) => ({
      ...prev,
      tags: prev.tags.includes(tagId)
        ? prev.tags.filter((t) => t !== tagId)
        : [...prev.tags, tagId],
    }));
  };

  const startOrFinishTimer = (item: GuidanceItem) => {
    if (timerRemaining[item.id] !== undefined) {
      setTimerRemaining((prev) => {
        const copy = { ...prev };
        delete copy[item.id];
        return copy;
      });
      onCompleteGuidance(item);
      return;
    }
    setTimerRemaining((prev) => ({ ...prev, [item.id]: item.timerSec }));
  };

  const matchingGuidance = GUIDANCE_LIBRARY.filter((g) => {
    if (inspection.dismissedGuidanceIds.includes(g.id)) return false;
    if (g.material !== material.id) return false;
    if (cleanliness < g.minClean || cleanliness > g.maxClean) return false;
    if (g.tags.length === 0) return true;
    return g.tags.some((t) => inspection.tags.includes(t));
  }).sort((a, b) => a.priority - b.priority);

  const ringColor = cleanliness >= 70 ? "#16A34A" : cleanliness >= 45 ? "#D97706" : "#DC2626";
  const circumference = 2 * Math.PI * 26;
  const strokeDashoffset = circumference * (1 - cleanliness / 100);

  const asIsCard = (
    <div
      key="as-is"
      className={`rounded-xl p-4 border border-red-200 dark:border-red-900/60 bg-red-50/70 dark:bg-red-950/25 space-y-2.5 transition-opacity ${
        inspection.committedClean === true ? "opacity-55" : "opacity-100"
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-bold text-red-700 dark:text-red-400">
          If submitted as-is
        </span>
        <span className="text-xs font-medium text-red-600 dark:text-red-400">
          Landfill risk
        </span>
      </div>
      <div className="text-xs font-medium text-[#141A15] dark:text-[#EDF2EE]">
        Destination: Landfill / Incinerator
      </div>
      <div className="grid grid-cols-2 gap-3 pt-1 text-xs">
        <div>
          <div className="text-[#5C665E] dark:text-[#96A698]">CO₂e emitted</div>
          <div className="text-sm font-bold font-mono tabular-nums text-red-700 dark:text-red-400">
            +{material.dirtyCo2Emitted.toFixed(2)} kg
          </div>
        </div>
        <div>
          <div className="text-[#5C665E] dark:text-[#96A698]">Recovered</div>
          <div className="text-sm font-bold font-mono tabular-nums text-[#141A15] dark:text-[#EDF2EE]">
            0.0 kg
          </div>
        </div>
      </div>
      <p className="text-xs text-[#2E3830] dark:text-[#C5D1C7] leading-relaxed">
        {material.fateDirty}
      </p>
      <p className="text-[11px] text-[#5C665E] dark:text-[#96A698]">
        {material.statNoteDirty}
      </p>
    </div>
  );

  const cleanCard = (
    <div
      key="clean"
      className={`rounded-xl p-4 border transition-opacity space-y-2.5 ${
        inspection.committedClean === true
          ? "border-[#16A34A] bg-[#ECFDF5]/90 dark:bg-[#142D1B]"
          : "border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-950/25"
      } ${inspection.committedClean === false ? "opacity-50" : "opacity-100"}`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-bold text-[#166534] dark:text-[#4ADE80]">
          If cleaned &amp; sorted
        </span>
        <span className="text-xs font-medium text-[#15803D] dark:text-[#86EFAC]">
          {inspection.committedClean === true ? "Committed" : "MRF recovery"}
        </span>
      </div>
      <div className="text-xs font-medium text-[#141A15] dark:text-[#EDF2EE]">
        Destination: Materials Recovery Facility
      </div>
      <div className="grid grid-cols-2 gap-3 pt-1 text-xs">
        <div>
          <div className="text-[#5C665E] dark:text-[#96A698]">CO₂e avoided</div>
          <div className="text-sm font-bold font-mono tabular-nums text-[#166534] dark:text-[#4ADE80]">
            −{material.cleanCo2Avoided.toFixed(2)} kg
          </div>
        </div>
        <div>
          <div className="text-[#5C665E] dark:text-[#96A698]">Recovered</div>
          <div className="text-sm font-bold font-mono tabular-nums text-[#15803D] dark:text-[#86EFAC]">
            {material.recoveredKg.toFixed(1)} kg
          </div>
        </div>
      </div>
      <p className="text-xs text-[#2E3830] dark:text-[#C5D1C7] leading-relaxed">
        {material.fateClean}
      </p>
      <p className="text-[11px] text-[#5C665E] dark:text-[#96A698]">
        {material.statNoteClean}
      </p>
    </div>
  );

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left Column: Camera HUD & Quick Demo Samples */}
      <div className="lg:col-span-5 space-y-5">
        <div className="bg-white dark:bg-[#161F17] rounded-2xl border border-[#DCE3DD] dark:border-[#263529] overflow-hidden">
          <div className="px-4 py-3 border-b border-[#E5EAE6] dark:border-[#263529] flex items-center justify-between gap-2">
            <h1 className="font-display font-bold text-sm sm:text-base text-[#141A15] dark:text-[#EDF2EE]">
              Waste inspection scanner
            </h1>
            <div className="flex items-center gap-2 text-xs font-mono tabular-nums text-[#5C665E] dark:text-[#96A698]">
              <span className={inspection.lux < 100 ? "text-amber-700 dark:text-amber-400 font-semibold" : ""}>
                {inspection.lux} lux
              </span>
              <span aria-hidden="true">·</span>
              <span>{inspection.source === "gemini-vision" ? "Live Vision" : "Demo Mode"}</span>
            </div>
          </div>

          <div className="relative bg-[#0E160F] aspect-[4/3] w-full flex items-center justify-center overflow-hidden">
            <video
              ref={videoRef}
              className={`w-full h-full object-cover ${cameraActive ? "block" : "hidden"}`}
              autoPlay
              playsInline
              muted
            />
            <canvas ref={canvasRef} className="hidden" />

            {!cameraActive && inspection.previewUrl && (
              <img
                src={inspection.previewUrl}
                alt={`Uploaded preview of ${material.label}`}
                referrerPolicy="no-referrer"
                className="w-full h-full object-contain bg-[#0E160F]"
              />
            )}

            {!cameraActive && !inspection.previewUrl && (
              <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center">
                <div className="mb-3 drop-shadow-lg">
                  <SampleIllustration materialId={inspection.material} />
                </div>
                <p className="text-white/95 text-sm font-semibold">
                  {inspection.subLabel}
                </p>
                <p className="text-white/60 text-xs mt-1">
                  Upload a photo, start the camera, or tap a sample below
                </p>
              </div>
            )}

            {flashOn && (
              <div className="pointer-events-none absolute inset-0 bg-white/20 mix-blend-screen" />
            )}

            {/* Corner Reticle */}
            <div className="pointer-events-none absolute inset-5 border border-dashed border-[#A5D6A7]/45 rounded-xl">
              <div className="absolute -top-0.5 -left-0.5 w-5 h-5 border-t-2 border-l-2 border-[#4ADE80] rounded-tl-lg" />
              <div className="absolute -top-0.5 -right-0.5 w-5 h-5 border-t-2 border-r-2 border-[#4ADE80] rounded-tr-lg" />
              <div className="absolute -bottom-0.5 -left-0.5 w-5 h-5 border-b-2 border-l-2 border-[#4ADE80] rounded-bl-lg" />
              <div className="absolute -bottom-0.5 -right-0.5 w-5 h-5 border-b-2 border-r-2 border-[#4ADE80] rounded-br-lg" />
            </div>

            {isAnalyzing && (
              <>
                <div className="scan-beam top-6" />
                <div className="absolute inset-0 bg-black/45 flex items-center justify-center">
                  <div className="bg-[#0E160F]/90 text-white px-4 py-2 rounded-lg text-xs font-semibold border border-white/15">
                    Inspecting image quality...
                  </div>
                </div>
              </>
            )}

            {inspection.lux < 100 && !isAnalyzing && (
              <div className="absolute top-3 left-3 right-3 bg-amber-400 text-[#141A15] text-xs font-semibold px-3 py-1.5 rounded-lg flex items-center gap-1.5">
                <Sun className="w-4 h-4 shrink-0" />
                <span>Dim lighting detected (&lt;100 lux) — toggle Flash or retake.</span>
              </div>
            )}

            {/* HUD Overlay Controls */}
            <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={toggleFlash}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap shrink-0 ${
                  flashOn
                    ? "bg-amber-400 text-[#141A15] border-amber-300"
                    : "bg-black/60 hover:bg-black/80 text-white border-white/20"
                }`}
              >
                <Zap className="w-3.5 h-3.5" />
                {flashOn ? "Flash on" : "Flash off"}
              </button>
              <button
                type="button"
                onClick={toggleAutoScan}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap shrink-0 ${
                  autoScanOn
                    ? "bg-[#16A34A] text-white border-[#4ADE80]"
                    : "bg-black/60 hover:bg-black/80 text-white border-white/20"
                }`}
              >
                <Activity className="w-3.5 h-3.5" />
                {autoScanOn ? "Auto-scan on" : "Auto-scan off"}
              </button>
            </div>
          </div>

          <div className="p-4 space-y-2.5">
            {apiError && (
              <div className="rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/30 px-3 py-2 text-xs text-red-700 dark:text-red-300">
                {apiError}
              </div>
            )}
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={startCamera}
                className="inline-flex items-center justify-center gap-2 bg-[#2D5A27] hover:bg-[#1F421B] text-white font-semibold text-sm py-2.5 px-3 rounded-xl transition-colors min-h-[44px] whitespace-nowrap"
              >
                <Camera className="w-4 h-4 shrink-0" />
                {cameraActive ? "Stop camera" : "Live camera"}
              </button>
              <label className="inline-flex items-center justify-center gap-2 bg-[#E8F3E8] hover:bg-[#D4E8D4] dark:bg-[#1E3321] dark:hover:bg-[#27412A] text-[#1F421B] dark:text-[#C8E6C9] font-semibold text-sm py-2.5 px-3 rounded-xl transition-colors cursor-pointer min-h-[44px] whitespace-nowrap">
                <Upload className="w-4 h-4 shrink-0" />
                <span>Upload photo</span>
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  className="hidden"
                  onChange={handleFileUpload}
                />
              </label>
            </div>
            {cameraActive && (
              <button
                type="button"
                disabled={isAnalyzing}
                onClick={() => captureFromVideo(false)}
                className="w-full inline-flex items-center justify-center gap-2 bg-[#16A34A] hover:bg-[#15803D] disabled:opacity-60 text-white font-semibold text-sm py-2.5 px-4 rounded-xl transition-colors min-h-[44px]"
              >
                <Aperture className="w-4 h-4" />
                {isAnalyzing ? "Inspecting..." : "Capture & inspect frame"}
              </button>
            )}
          </div>
        </div>

        {/* Quick Test Samples */}
        <div className="bg-white dark:bg-[#161F17] rounded-2xl border border-[#DCE3DD] dark:border-[#263529] p-4">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-semibold text-[#141A15] dark:text-[#EDF2EE]">
              Quick test samples
            </h2>
            <button
              type="button"
              onClick={onOpenManual}
              className="text-xs font-semibold text-[#2D5A27] dark:text-[#86EFAC] hover:underline whitespace-nowrap"
            >
              Manual select
            </button>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {SAMPLE_ITEMS.map((sample) => (
              <button
                key={sample.id}
                type="button"
                onClick={() => {
                  stopCamera();
                  setTimerRemaining({});
                  setApiError(null);
                  onRunSample(sample);
                }}
                className="text-left p-2.5 rounded-xl border border-[#E5EAE6] dark:border-[#263529] hover:border-[#2D5A27] dark:hover:border-[#4ADE80] hover:bg-[#F3F8F3] dark:hover:bg-[#1D2B1F] transition-colors"
              >
                <div className="text-xs font-semibold text-[#141A15] dark:text-[#EDF2EE] truncate">
                  {sample.name}
                </div>
                <div className="text-[11px] text-[#5C665E] dark:text-[#96A698] tabular-nums mt-0.5">
                  {sample.tags.length > 0 ? `${sample.tags.length} issue(s)` : "Clean"} · {sample.confidence}%
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Right Column: Result, Readiness, Dual Scenario & Corrective Steps */}
      <div className="lg:col-span-7 space-y-5">
        <div className="bg-white dark:bg-[#161F17] rounded-2xl border border-[#DCE3DD] dark:border-[#263529] overflow-hidden">
          {inspection.material === "EWASTE" && (
            <div className="bg-[#B45309] text-white px-4 py-2.5 text-xs sm:text-sm font-semibold flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>Do not place in curbside bins — hazardous electronics material</span>
            </div>
          )}

          <div className="p-5 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="space-y-2 flex-1 min-w-[200px]">
                <div className="flex flex-wrap items-center gap-2.5">
                  <span
                    className="text-lg sm:text-xl font-display font-bold tracking-tight"
                    style={{ color: material.color }}
                  >
                    {material.label}
                  </span>
                  <button
                    type="button"
                    onClick={onOpenRules}
                    className="px-2.5 py-1 rounded-md text-xs font-semibold transition-opacity hover:opacity-90 whitespace-nowrap"
                    style={{ backgroundColor: readiness.bg, color: readiness.text }}
                    title="View municipal rules"
                  >
                    {readiness.badge}
                  </button>
                </div>

                {/* 3-Tier Confidence Bar */}
                <div className="flex items-center gap-2.5">
                  <div className="w-24 h-1.5 bg-[#E5EAE6] dark:bg-[#263529] rounded-full overflow-hidden">
                    <div
                      className="h-full rounded-full transition-transform origin-left duration-300"
                      style={{
                        width: `${inspection.confidence}%`,
                        backgroundColor: confInfo.color,
                      }}
                    />
                  </div>
                  <span className="text-xs text-[#5C665E] dark:text-[#96A698] tabular-nums">
                    {confInfo.label}
                  </span>
                </div>

                <p className="text-xs text-[#5C665E] dark:text-[#96A698] leading-relaxed">
                  {inspection.observation}
                </p>
              </div>

              {/* Cleanliness Gauge */}
              <div className="flex items-center gap-3 shrink-0">
                <div className="relative w-16 h-16 flex items-center justify-center">
                  <svg viewBox="0 0 64 64" className="w-16 h-16 -rotate-90">
                    <circle
                      cx="32"
                      cy="32"
                      r="26"
                      fill="none"
                      stroke="currentColor"
                      className="text-[#E5EAE6] dark:text-[#263529]"
                      strokeWidth="6"
                    />
                    <circle
                      cx="32"
                      cy="32"
                      r="26"
                      fill="none"
                      stroke={ringColor}
                      strokeWidth="6"
                      strokeLinecap="round"
                      strokeDasharray={circumference.toFixed(2)}
                      strokeDashoffset={strokeDashoffset.toFixed(2)}
                    />
                  </svg>
                  <span
                    className="absolute text-sm font-bold font-mono tabular-nums"
                    style={{ color: ringColor }}
                  >
                    {cleanliness}%
                  </span>
                </div>
                <div>
                  <div className="text-xs text-[#5C665E] dark:text-[#96A698]">
                    {inspection.material === "TEXTILE" ? "Textile grade" : "Cleanliness"}
                  </div>
                  <div
                    className="text-sm font-bold mt-0.5"
                    style={{ color: ringColor }}
                  >
                    {inspection.material === "TEXTILE"
                      ? cleanliness >= 80
                        ? "Gently worn"
                        : cleanliness >= 50
                        ? "Moderate"
                        : "Damaged"
                      : isClean
                      ? "Clean"
                      : "Needs prep"}
                  </div>
                </div>
              </div>
            </div>

            {/* Cleanliness Bar */}
            <div className="w-full h-2.5 bg-[#E5EAE6] dark:bg-[#263529] rounded-full overflow-hidden">
              <div
                className="h-full clean-bar-stripe rounded-full transition-all duration-300"
                style={{ width: `${cleanliness}%`, backgroundColor: ringColor }}
              />
            </div>

            {/* Specialized Textile / E-Waste Assessment */}
            {inspection.material === "TEXTILE" && (
              <div className="pt-3 border-t border-[#E5EAE6] dark:border-[#263529] space-y-1.5 text-xs">
                <div className="font-semibold text-[#15803D] dark:text-[#4ADE80] flex items-center gap-1.5">
                  <Shirt className="w-4 h-4" /> Textile stream assessment
                </div>
                <p className="text-[#2E3830] dark:text-[#C5D1C7]">
                  {cleanliness >= 80
                    ? "Donate or reuse locally — extends garment life and cuts carbon footprint by ~24%."
                    : cleanliness >= 50
                    ? "Repair buttons/seams or route to a textile recycler after removing metal hardware."
                    : "Route to a textile recycler for downcycling into insulation or wiping cloths."}
                </p>
              </div>
            )}

            {inspection.material === "EWASTE" && (
              <div className="pt-3 border-t border-[#E5EAE6] dark:border-[#263529] space-y-2 text-xs">
                <div className="font-semibold text-[#B45309] dark:text-[#FBBF24] flex items-center gap-1.5">
                  <Cpu className="w-4 h-4" /> E-waste condition
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {(["functional", "damaged", "non_functional", "cables"] as EwasteCondition[]).map(
                    (cond) => (
                      <button
                        key={cond}
                        type="button"
                        onClick={() =>
                          onUpdateInspection((prev) => ({ ...prev, ewasteCondition: cond }))
                        }
                        className={`px-3 py-1 rounded-lg text-xs font-medium border transition-colors capitalize ${
                          inspection.ewasteCondition === cond
                            ? "bg-[#B45309] text-white border-[#B45309]"
                            : "bg-transparent text-[#2E3830] dark:text-[#C5D1C7] border-[#DCE3DD] dark:border-[#263529] hover:border-[#B45309]"
                        }`}
                      >
                        {cond.replace("_", " ")}
                      </button>
                    )
                  )}
                </div>
                <p className="text-[#2E3830] dark:text-[#C5D1C7]">
                  {inspection.ewasteCondition === "functional"
                    ? "Back up data, factory reset, and donate locally (offsets ~80 kg CO₂e manufacturing)."
                    : inspection.ewasteCondition === "damaged"
                    ? "Visit a local Repair Cafe before end-of-life recycling."
                    : inspection.ewasteCondition === "cables"
                    ? "Coil and bring to a certified e-waste cable recovery bin for copper recovery."
                    : "Power off completely and deliver to a certified hazardous e-waste drop-off."}
                </p>
              </div>
            )}

            {/* Readiness Rule Notice */}
            <div className="flex items-start gap-2.5 text-xs sm:text-sm text-[#2E3830] dark:text-[#C5D1C7] pt-3 border-t border-[#E5EAE6] dark:border-[#263529]">
              <Info className="w-4 h-4 text-[#2D5A27] dark:text-[#86EFAC] shrink-0 mt-0.5" />
              <span>{readiness.message}</span>
            </div>

            {/* Interactive Contamination Tags */}
            <div className="space-y-2 pt-1">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-[#141A15] dark:text-[#EDF2EE]">
                  Contamination tags (tap to toggle)
                </span>
                <span className="font-mono tabular-nums text-[#5C665E] dark:text-[#96A698]">
                  {inspection.inferenceMs} ms
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                {Object.values(CONTAMINATION_TAGS).map((tag) => {
                  const active = inspection.tags.includes(tag.id);
                  return (
                    <button
                      key={tag.id}
                      type="button"
                      onClick={() => toggleTag(tag.id)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                        active
                          ? "border-current"
                          : "border-[#DCE3DD] dark:border-[#263529] text-[#5C665E] dark:text-[#96A698] opacity-70 hover:opacity-100"
                      }`}
                      style={
                        active
                          ? {
                              backgroundColor: tag.bgLight,
                              color: tag.color,
                              borderColor: tag.color,
                            }
                          : undefined
                      }
                    >
                      <span>{tag.label}</span>
                      {active && (
                        <span className="font-mono tabular-nums opacity-80">
                          −{tag.penalty}%
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Primary Actions */}
            <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-[#E5EAE6] dark:border-[#263529]">
              <button
                type="button"
                onClick={() => onSaveInspection(false)}
                className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 bg-[#2D5A27] hover:bg-[#1F421B] text-white text-xs sm:text-sm font-semibold px-4 py-2.5 rounded-xl transition-colors min-h-[44px] whitespace-nowrap"
              >
                <CheckCircle2 className="w-4 h-4" />
                Save inspection
              </button>
              <button
                type="button"
                onClick={() => onSaveInspection(true)}
                className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 bg-[#15803D] hover:bg-[#166534] text-white text-xs sm:text-sm font-semibold px-4 py-2.5 rounded-xl transition-colors min-h-[44px] whitespace-nowrap"
              >
                <Layers className="w-4 h-4" />
                Add to batch
              </button>
              <button
                type="button"
                onClick={() =>
                  onFindDropoff(
                    inspection.material === "TEXTILE"
                      ? "Textiles"
                      : inspection.material === "EWASTE"
                      ? "E-Waste"
                      : "Recyclables"
                  )
                }
                className="inline-flex items-center justify-center gap-1.5 border border-[#DCE3DD] dark:border-[#263529] hover:bg-[#F3F8F3] dark:hover:bg-[#1D2B1F] text-[#141A15] dark:text-[#EDF2EE] text-xs sm:text-sm font-medium px-3.5 py-2.5 rounded-xl transition-colors min-h-[44px] whitespace-nowrap"
              >
                <Navigation className="w-4 h-4 text-[#2D5A27] dark:text-[#86EFAC]" />
                Drop-offs
              </button>
              <button
                type="button"
                onClick={() => {
                  const next = SAMPLE_ITEMS[Math.floor(Math.random() * SAMPLE_ITEMS.length)];
                  stopCamera();
                  setTimerRemaining({});
                  setApiError(null);
                  onRunSample(next);
                }}
                className="inline-flex items-center justify-center gap-1.5 border border-[#DCE3DD] dark:border-[#263529] hover:bg-[#F3F8F3] dark:hover:bg-[#1D2B1F] text-[#141A15] dark:text-[#EDF2EE] text-xs sm:text-sm font-medium px-3 py-2.5 rounded-xl transition-colors min-h-[44px] whitespace-nowrap"
              >
                <RotateCcw className="w-4 h-4" />
                Next sample
              </button>
            </div>
          </div>
        </div>

        {/* Dual-Scenario Sorting Prediction */}
        <div className="bg-white dark:bg-[#161F17] rounded-2xl border border-[#DCE3DD] dark:border-[#263529] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display font-bold text-sm sm:text-base text-[#141A15] dark:text-[#EDF2EE]">
                What-if sorting prediction
              </h2>
              <p className="text-xs text-[#5C665E] dark:text-[#96A698]">
                Compare landfill contamination risk against cleaned recovery impact
              </p>
            </div>
            <button
              type="button"
              onClick={onSwapScenarios}
              className="inline-flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-lg border border-[#DCE3DD] dark:border-[#263529] hover:bg-[#F3F8F3] dark:hover:bg-[#1D2B1F] text-[#141A15] dark:text-[#EDF2EE] transition-colors whitespace-nowrap"
            >
              <ArrowLeftRight className="w-3.5 h-3.5" />
              Swap order
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {scenariosSwapped ? [cleanCard, asIsCard] : [asIsCard, cleanCard]}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="text-xs text-[#5C665E] dark:text-[#96A698]">
              Contamination level:{" "}
              <strong className="font-mono tabular-nums text-[#141A15] dark:text-[#EDF2EE]">
                {100 - cleanliness}%
              </strong>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  onUpdateInspection((prev) => ({
                    ...prev,
                    committedClean: prev.committedClean === true ? null : true,
                  }));
                  if (inspection.committedClean !== true) {
                    onNotify("Committed to cleaning this item");
                  }
                }}
                className={`inline-flex items-center gap-1.5 text-xs font-semibold px-3.5 py-2 rounded-lg border transition-colors whitespace-nowrap ${
                  inspection.committedClean === true
                    ? "bg-[#2D5A27] text-white border-[#2D5A27]"
                    : "bg-[#E8F3E8] dark:bg-[#1E3321] text-[#1F421B] dark:text-[#C8E6C9] border-[#B7D7B7] dark:border-[#2F4F33] hover:bg-[#D4E8D4]"
                }`}
              >
                <Sparkles className="w-3.5 h-3.5" />
                {inspection.committedClean === true ? "Committed to clean" : "I will clean this"}
              </button>
              <button
                type="button"
                onClick={() => onUpdateInspection((prev) => ({ ...prev, committedClean: false }))}
                className="text-xs font-medium px-3 py-2 rounded-lg text-[#5C665E] dark:text-[#96A698] hover:bg-[#F3F8F3] dark:hover:bg-[#1D2B1F] transition-colors whitespace-nowrap"
              >
                Skip
              </button>
            </div>
          </div>
        </div>

        {/* Corrective Guidance */}
        <div className="bg-white dark:bg-[#161F17] rounded-2xl border border-[#DCE3DD] dark:border-[#263529] p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display font-bold text-sm sm:text-base text-[#141A15] dark:text-[#EDF2EE]">
                Corrective guidance
              </h2>
              <p className="text-xs text-[#5C665E] dark:text-[#96A698]">
                Tailored for {city.name}
                <span aria-hidden="true"> · </span>
                <span className="tabular-nums">
                  {matchingGuidance.length === 0
                    ? "Ready"
                    : `${matchingGuidance.length} step${matchingGuidance.length > 1 ? "s" : ""}`}
                </span>
              </p>
            </div>
          </div>

          {matchingGuidance.length === 0 ? (
            <div className="flex items-start gap-3 pt-2 border-t border-[#E5EAE6] dark:border-[#263529]">
              <div className="w-8 h-8 rounded-lg bg-[#16A34A] text-white flex items-center justify-center shrink-0">
                <Check className="w-4 h-4" />
              </div>
              <div>
                <h3 className="font-semibold text-sm text-[#166534] dark:text-[#4ADE80]">
                  No corrective steps needed
                </h3>
                <p className="text-xs text-[#5C665E] dark:text-[#96A698] mt-0.5">
                  This {material.label} has no blocking contamination tags under {city.name} rules.
                </p>
              </div>
            </div>
          ) : (
            <div className="divide-y divide-[#E5EAE6] dark:divide-[#263529]">
              {matchingGuidance.map((item) => {
                const done = inspection.completedGuidanceIds.includes(item.id);
                const activeSec = timerRemaining[item.id];
                const variantBody = item.variants[cityId] || item.body;
                return (
                  <div key={item.id} className={`py-4 first:pt-2 last:pb-0 ${done ? "opacity-65" : ""}`}>
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-3">
                        <div
                          className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${
                            item.material === "EWASTE"
                              ? "bg-[#B45309] text-white"
                              : "bg-[#E8F3E8] dark:bg-[#1E3321] text-[#2D5A27] dark:text-[#86EFAC]"
                          }`}
                        >
                          <GuidanceIcon icon={item.icon} />
                        </div>
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                            <h3 className="font-semibold text-sm text-[#141A15] dark:text-[#EDF2EE]">
                              {item.title}
                            </h3>
                            <span className="text-xs text-[#5C665E] dark:text-[#96A698]">
                              {item.time}
                              {done ? " · Done" : ""}
                            </span>
                          </div>
                          <p className="text-xs text-[#2E3830] dark:text-[#C5D1C7] leading-relaxed">
                            {variantBody}
                          </p>
                          <p className="text-[11px] font-medium text-[#2D5A27] dark:text-[#86EFAC]">
                            {item.impactNote}
                          </p>
                        </div>
                      </div>
                      {item.dismissible && (
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateInspection((prev) => ({
                              ...prev,
                              dismissedGuidanceIds: [...prev.dismissedGuidanceIds, item.id],
                            }))
                          }
                          className="text-[#5C665E] hover:text-[#141A15] dark:hover:text-white p-1"
                          aria-label={`Dismiss ${item.title}`}
                        >
                          <X className="w-4 h-4" />
                        </button>
                      )}
                    </div>

                    <div className="mt-3 pl-11 flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={done}
                        onClick={() => onCompleteGuidance(item)}
                        className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                          done
                            ? "bg-[#E5EAE6] dark:bg-[#263529] text-[#5C665E] dark:text-[#96A698] cursor-default"
                            : item.material === "EWASTE"
                            ? "bg-[#B45309] hover:bg-[#92400E] text-white"
                            : "bg-[#2D5A27] hover:bg-[#1F421B] text-white"
                        }`}
                      >
                        {done ? "Completed" : item.actionText}
                      </button>

                      {!done && item.timerSec > 0 && (
                        <button
                          type="button"
                          onClick={() => startOrFinishTimer(item)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-[#DCE3DD] dark:border-[#263529] hover:bg-[#F3F8F3] dark:hover:bg-[#1D2B1F] text-[#141A15] dark:text-[#EDF2EE] transition-colors whitespace-nowrap tabular-nums"
                        >
                          <Timer className="w-3.5 h-3.5 text-[#2D5A27] dark:text-[#86EFAC]" />
                          {activeSec !== undefined ? `${activeSec}s — tap when done` : `Start ${item.timerSec}s timer`}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
