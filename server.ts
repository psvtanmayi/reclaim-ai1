import "dotenv/config";
import express, { type Request, type Response } from "express";
import path from "path";
import fs from "fs";
import { fileURLToPath } from "url";
import { GoogleGenAI } from "@google/genai";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === "production";

const ALLOWED_MATERIALS = [
  "PET",
  "HDPE",
  "PAPER_CUP",
  "ALUMINUM",
  "GLASS",
  "COMPOSITE",
  "TEXTILE",
  "EWASTE",
] as const;

const ALLOWED_TAGS = [
  "food_residue",
  "liquid",
  "non_recyclable_attachments",
  "textile_contamination",
  "e_waste_hazard",
  "composite_material",
] as const;

function getGeminiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { "User-Agent": "aistudio-build" } },
  });
}

async function createServer() {
  const app = express();
  app.use(express.json({ limit: "12mb" }));

  // Health check
  app.get("/api/health", (_req: Request, res: Response) => {
    res.json({ ok: true, aiConfigured: Boolean(process.env.GEMINI_API_KEY) });
  });

  // Real Gemini Vision Waste Inspection Endpoint
  app.post("/api/inspect", async (req: Request, res: Response) => {
    const startTime = Date.now();
    try {
      const { imageBase64, mimeType, cityName, estimatedLux } = req.body ?? {};

      if (!imageBase64 || typeof imageBase64 !== "string") {
        res.status(400).json({ error: "Missing base64 image data." });
        return;
      }

      const ai = getGeminiClient();
      if (!ai) {
        res.status(503).json({
          error:
            "AI inspection key is not configured yet. Use Quick Test Samples or set GEMINI_API_KEY in Settings > Secrets.",
        });
        return;
      }

      // Strip data URL prefix if client sent one
      const cleanBase64 = imageBase64.includes(",")
        ? imageBase64.split(",")[1]
        : imageBase64;
      const safeMime =
        typeof mimeType === "string" && mimeType.startsWith("image/")
          ? mimeType
          : "image/jpeg";

      const systemPrompt = `You are a municipal recycling quality inspector AI for RECLAIM AI.
Analyze the uploaded photo of a waste/recyclable item and classify it into EXACTLY one material category:
- PET (clear/colored plastic drink bottle, #1 PET)
- HDPE (opaque plastic jug/detergent bottle, #2 HDPE)
- PAPER_CUP (disposable paper cup or lined beverage cup)
- ALUMINUM (metal soda/beverage can or clean foil tray)
- GLASS (glass bottle or sauce jar)
- COMPOSITE (chip wrapper, plastic film bag, multi-layer carton, laminated packaging)
- TEXTILE (clothing, garment, hoodie, shirt, fabric scrap, shoe)
- EWASTE (phone, battery, charger, cable, laptop, electronics, power bank)

Also detect every visible contamination issue from ONLY these exact tag IDs:
- food_residue (food grease, sauce, crumbs, soap crust, residue)
- liquid (visible water, coffee, soda, or wet interior)
- non_recyclable_attachments (cap, lid, straw, pump nozzle, metal lid on jar)
- textile_contamination (stain, tear, zipper/buttons/hardware on clothing)
- e_waste_hazard (battery, circuit board, cracked screen, electronics hazard)
- composite_material (plastic lining, foil lamination, multi-layer packaging)

Assess confidence (0-100 integer). Lower confidence if lighting is dim (${typeof estimatedLux === "number" ? estimatedLux + " lux" : "unknown lux"}), blurry, or partially occluded.
Return a short human-readable subLabel (e.g., "PET Soda Bottle with Cap", "Stained Cotton Hoodie", "Cracked Smartphone").
Return concise observation notes explaining what you see in 1 sentence so the user trusts the inspection.
For TEXTILE items, set textileCondition to "gently_worn", "moderate", or "damaged".
For EWASTE items, set ewasteCondition to "functional", "damaged", "non_functional", or "cables".
Context city: ${typeof cityName === "string" ? cityName : "Bengaluru, India"}.`;

      const interaction = await ai.interactions.create({
        model: "gemini-helium",
        system_instruction: systemPrompt,
        input: [
          {
            type: "image",
            mime_type: safeMime as "image/jpeg" | "image/png" | "image/webp" | "image/gif",
            data: cleanBase64,
          },
          {
            type: "text",
            text: "Inspect this waste item for material type, cleanliness, and visible contamination tags.",
          },
        ],
        store: false,
        generation_config: { thinking_level: "minimal" },
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: {
            type: "object",
            properties: {
              material: {
                type: "string",
                enum: [...ALLOWED_MATERIALS],
              },
              subLabel: { type: "string" },
              confidence: { type: "integer" },
              tags: {
                type: "array",
                items: {
                  type: "string",
                  enum: [...ALLOWED_TAGS],
                },
              },
              observation: { type: "string" },
              textileCondition: {
                type: "string",
                enum: ["gently_worn", "moderate", "damaged"],
              },
              ewasteCondition: {
                type: "string",
                enum: ["functional", "damaged", "non_functional", "cables"],
              },
            },
            required: ["material", "subLabel", "confidence", "tags", "observation"],
          },
        },
      });

      const rawText = interaction.output_text?.trim();
      if (!rawText) {
        res.status(502).json({ error: "AI returned an empty inspection response." });
        return;
      }

      const parsed = JSON.parse(rawText) as {
        material: string;
        subLabel: string;
        confidence: number;
        tags: string[];
        observation: string;
        textileCondition?: string;
        ewasteCondition?: string;
      };

      const safeMaterial = (ALLOWED_MATERIALS as readonly string[]).includes(parsed.material)
        ? parsed.material
        : "PET";
      const safeTags = Array.from(
        new Set(
          (Array.isArray(parsed.tags) ? parsed.tags : []).filter((t) =>
            (ALLOWED_TAGS as readonly string[]).includes(t)
          )
        )
      );
      if (safeMaterial === "EWASTE" && !safeTags.includes("e_waste_hazard")) {
        safeTags.push("e_waste_hazard");
      }

      const inferenceMs = Date.now() - startTime;

      res.json({
        material: safeMaterial,
        subLabel: String(parsed.subLabel || safeMaterial).slice(0, 64),
        confidence: Math.max(15, Math.min(99, Math.round(Number(parsed.confidence) || 75))),
        tags: safeTags,
        observation: String(parsed.observation || "Visual inspection completed.").slice(0, 280),
        textileCondition: parsed.textileCondition || "moderate",
        ewasteCondition: parsed.ewasteCondition || "damaged",
        inferenceMs,
        source: "gemini-vision",
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to inspect image.";
      console.error("[/api/inspect error]", message);
      const isQuota = message.includes("RESOURCE_EXHAUSTED") || message.includes("429") || message.toLowerCase().includes("quota");
      const status =
        message.includes("API_KEY_INVALID") || message.includes("PERMISSION_DENIED")
          ? 403
          : isQuota
          ? 429
          : 500;
      const friendly = isQuota
        ? "AI vision quota/rate limit reached right now. Wait a minute or use Quick Test Samples / Manual select."
        : message;
      res.status(status).json({ error: friendly });
    }
  });

  // Real Gemini Vision Multi-Item Whole-Bag Audit Endpoint
  app.post("/api/inspect-bag", async (req: Request, res: Response) => {
    const startTime = Date.now();
    try {
      const { imageBase64, mimeType, cityName, estimatedLux } = req.body ?? {};

      if (!imageBase64 || typeof imageBase64 !== "string") {
        res.status(400).json({ error: "Missing base64 image data." });
        return;
      }

      const ai = getGeminiClient();
      if (!ai) {
        res.status(503).json({
          error:
            "AI inspection key is not configured yet. Use Load Sample Mixed Bag or set GEMINI_API_KEY in Settings > Secrets.",
        });
        return;
      }

      const cleanBase64 = imageBase64.includes(",")
        ? imageBase64.split(",")[1]
        : imageBase64;
      const safeMime =
        typeof mimeType === "string" && mimeType.startsWith("image/")
          ? mimeType
          : "image/jpeg";

      const systemPrompt = `You are a municipal recycling quality auditor for RECLAIM AI analyzing a photo of a WHOLE BAG or pile of mixed waste/recyclables.
Identify every distinct visible waste item (between 1 and 10 items) and return structured data for each item.
For each item, pick EXACTLY one material ID from:
PET, HDPE, PAPER_CUP, ALUMINUM, GLASS, COMPOSITE, TEXTILE, EWASTE.

Detect all visible contamination tag IDs from ONLY:
food_residue, liquid, non_recyclable_attachments, textile_contamination, e_waste_hazard, composite_material.

Estimate realistic confidence (0-100) accounting for overlap and lighting (${typeof estimatedLux === "number" ? estimatedLux + " lux" : "unknown lux"}).
Estimate fixSeconds (integer 0-180): realistic seconds needed to rinse/remove cap/separate that item (0 if already clean).
Provide:
- dominoSummary: ONE crisp punchy sentence explaining which specific item(s) could contaminate or trigger load rejection for the rest of the bag in ${typeof cityName === "string" ? cityName : "Bengaluru, India"}.
- rescueSummary: ONE crisp sentence explaining what happens if the user spends the estimated fix time before binning.`;

      const interaction = await ai.interactions.create({
        model: "gemini-helium",
        system_instruction: systemPrompt,
        input: [
          {
            type: "image",
            mime_type: safeMime as "image/jpeg" | "image/png" | "image/webp" | "image/gif",
            data: cleanBase64,
          },
          {
            type: "text",
            text: "Audit every visible waste item in this bag or pile, detect contamination tags, and explain the domino contamination risk.",
          },
        ],
        store: false,
        generation_config: { thinking_level: "low" },
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: {
            type: "object",
            properties: {
              items: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    material: { type: "string", enum: [...ALLOWED_MATERIALS] },
                    subLabel: { type: "string" },
                    confidence: { type: "integer" },
                    tags: {
                      type: "array",
                      items: { type: "string", enum: [...ALLOWED_TAGS] },
                    },
                    observation: { type: "string" },
                    fixSeconds: { type: "integer" },
                  },
                  required: [
                    "material",
                    "subLabel",
                    "confidence",
                    "tags",
                    "observation",
                    "fixSeconds",
                  ],
                },
              },
              dominoSummary: { type: "string" },
              rescueSummary: { type: "string" },
            },
            required: ["items", "dominoSummary", "rescueSummary"],
          },
        },
      });

      const rawText = interaction.output_text?.trim();
      if (!rawText) {
        res.status(502).json({ error: "AI returned an empty bag audit response." });
        return;
      }

      const parsed = JSON.parse(rawText) as {
        items?: Array<{
          material: string;
          subLabel: string;
          confidence: number;
          tags: string[];
          observation: string;
          fixSeconds: number;
        }>;
        dominoSummary?: string;
        rescueSummary?: string;
      };

      const safeItems = (Array.isArray(parsed.items) ? parsed.items : [])
        .slice(0, 10)
        .map((it, idx) => {
          const mat = (ALLOWED_MATERIALS as readonly string[]).includes(it.material)
            ? it.material
            : "PET";
          const tags = Array.from(
            new Set(
              (Array.isArray(it.tags) ? it.tags : []).filter((t) =>
                (ALLOWED_TAGS as readonly string[]).includes(t)
              )
            )
          );
          if (mat === "EWASTE" && !tags.includes("e_waste_hazard")) {
            tags.push("e_waste_hazard");
          }
          return {
            id: `bag-${Date.now()}-${idx}`,
            material: mat,
            subLabel: String(it.subLabel || mat).slice(0, 64),
            confidence: Math.max(15, Math.min(99, Math.round(Number(it.confidence) || 72))),
            tags,
            observation: String(it.observation || "Detected in mixed bag audit.").slice(0, 220),
            fixSeconds: Math.max(0, Math.min(180, Math.round(Number(it.fixSeconds) || 0))),
            fixed: false,
          };
        });

      const inferenceMs = Date.now() - startTime;

      res.json({
        items: safeItems,
        dominoSummary: String(
          parsed.dominoSummary ||
            "Contaminated or hazardous items inside a mixed bag can trigger full-load rejection."
        ).slice(0, 280),
        rescueSummary: String(
          parsed.rescueSummary ||
            "Quickly rinsing or separating flagged items keeps the rest of the bag recoverable."
        ).slice(0, 280),
        inferenceMs,
        source: "gemini-vision-bag",
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to audit mixed bag.";
      console.error("[/api/inspect-bag error]", message);
      const isQuota = message.includes("RESOURCE_EXHAUSTED") || message.includes("429") || message.toLowerCase().includes("quota");
      const status =
        message.includes("API_KEY_INVALID") || message.includes("PERMISSION_DENIED")
          ? 403
          : isQuota
          ? 429
          : 500;
      const friendly = isQuota
        ? "AI vision quota/rate limit reached right now. Wait a minute or use Load sample 5-item mixed bag."
        : message;
      res.status(status).json({ error: friendly });
    }
  });

  // Helper with AbortController timeout so lookups never hang
  async function fetchWithTimeout(url: string, init: RequestInit = {}, timeoutMs = 8000) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      return await fetch(url, { ...init, signal: controller.signal });
    } finally {
      clearTimeout(timer);
    }
  }

  // Live Worldwide Local Recycling Centers Lookup via FREE OpenStreetMap (Nominatim + Overpass)
  // Zero Gemini API quota or credits consumed!
  app.post("/api/local-resources", async (req: Request, res: Response) => {
    try {
      const { query } = req.body ?? {};
      const cleanQuery = typeof query === "string" ? query.trim().slice(0, 120) : "";
      if (!cleanQuery) {
        res.status(400).json({ error: "Enter a city name, neighborhood, or postal code." });
        return;
      }

      // Step 1: Geocode the requested city/postal code via Nominatim (force English names)
      const geoUrl = `https://nominatim.openstreetmap.org/search?format=jsonv2&accept-language=en&limit=1&q=${encodeURIComponent(
        cleanQuery
      )}`;
      const geoResp = await fetchWithTimeout(geoUrl, {
        headers: {
          "User-Agent": "RECLAIM-AI-Recycling-App/1.0 (https://github.com)",
          Accept: "application/json",
          "Accept-Language": "en",
        },
      });

      if (!geoResp.ok) {
        res.status(502).json({ error: "Location lookup service is busy. Try again in a few seconds." });
        return;
      }

      const geoData = (await geoResp.json()) as Array<{
        lat: string;
        lon: string;
        display_name: string;
      }>;

      if (!Array.isArray(geoData) || geoData.length === 0) {
        res.status(404).json({ error: `Could not find a location matching "${cleanQuery}".` });
        return;
      }

      const lat = Number(geoData[0].lat);
      const lon = Number(geoData[0].lon);
      const parts = geoData[0].display_name.split(",").map((p) => p.trim()).filter(Boolean);
      const cityLabel = parts.length > 1 ? `${parts[0]}, ${parts[parts.length - 1]}` : parts[0];

      // Step 2: Query real nearby recycling centers, waste stations, and charity/reuse shops via Overpass
      const overpassQuery = `[out:json][timeout:10];
(
  node["amenity"="recycling"](around:15000,${lat},${lon});
  way["amenity"="recycling"](around:15000,${lat},${lon});
  node["shop"="charity"](around:15000,${lat},${lon});
  node["shop"="second_hand"](around:15000,${lat},${lon});
  node["amenity"="waste_transfer_station"](around:15000,${lat},${lon});
);
out center 25;`;

      const overResp = await fetchWithTimeout("https://overpass-api.de/api/interpreter", {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          "User-Agent": "RECLAIM-AI-Recycling-App/1.0",
        },
        body: `data=${encodeURIComponent(overpassQuery)}`,
      }, 9500);

      let elements: Array<{
        id: number;
        type: string;
        lat?: number;
        lon?: number;
        center?: { lat: number; lon: number };
        tags?: Record<string, string>;
      }> = [];

      if (overResp.ok) {
        const overJson = (await overResp.json()) as { elements?: typeof elements };
        elements = Array.isArray(overJson.elements) ? overJson.elements : [];
      }

      // Deduplicate & prefer named locations with clear tags
      const seen = new Set<string>();
      const centers: string[] = [];
      const sources: Array<{ url: string; title?: string }> = [
        {
          url: `https://www.openstreetmap.org/#map=12/${lat.toFixed(4)}/${lon.toFixed(4)}`,
          title: `OpenStreetMap — ${cityLabel}`,
        },
        {
          url: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
            `recycling center near ${cityLabel}`
          )}`,
          title: `Google Maps — Recycling near ${cityLabel}`,
        },
      ];

      // Sort named places first
      const sorted = [...elements].sort((a, b) => {
        const aName = a.tags?.name ? 1 : 0;
        const bName = b.tags?.name ? 1 : 0;
        return bName - aName;
      });

      for (const el of sorted) {
        if (centers.length >= 8) break;
        const tags = el.tags || {};
        const name = tags.name || tags.operator || (tags.recycling_type === "centre" ? "Public Recycling Centre" : "");
        if (!name) continue;
        const key = name.toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);

        const elLat = el.lat ?? el.center?.lat ?? lat;
        const elLon = el.lon ?? el.center?.lon ?? lon;
        const street = [tags["addr:street"], tags["addr:housenumber"], tags["addr:city"]]
          .filter(Boolean)
          .join(" ");
        const acceptsKeys = Object.keys(tags)
          .filter((k) => k.startsWith("recycling:") && tags[k] === "yes")
          .map((k) => k.replace("recycling:", "").replace(/_/g, " "));
        const category =
          tags.shop === "charity" || tags.shop === "second_hand"
            ? "Reuse / Textiles"
            : tags.amenity === "waste_transfer_station"
            ? "Municipal Transfer Station"
            : tags.recycling_type === "centre"
            ? "Recycling Centre"
            : "Drop-Off Bin";
        const acceptText =
          acceptsKeys.length > 0
            ? `Accepts: ${acceptsKeys.slice(0, 6).join(", ")}`
            : "Check on-site signage via Maps";
        const hours = tags.opening_hours ? ` · Hours: ${tags.opening_hours}` : "";
        const loc = street ? `${street} · ` : "";

        centers.push(`- **${name}** (${category}) — ${loc}${acceptText}${hours}`);
        sources.push({
          url: `https://www.google.com/maps/search/?api=1&query=${elLat},${elLon}`,
          title: `${name} (Map)`,
        });
      }

      const markdown =
        centers.length > 0
          ? [
              `### Real Recycling & Reuse Locations — ${cityLabel}`,
              `Live data fetched directly from **OpenStreetMap** (free, no AI quota used):`,
              ...centers,
              `### How to Check Official Rules`,
              `- Use the Google Maps or OpenStreetMap links below to verify hours and exact bin intake for **${cityLabel}**.`,
            ].join("\n")
          : [
              `### ${cityLabel}`,
              `- OpenStreetMap did not list named recycling centers within 15 km right now.`,
              `- Click the Google Maps link below to see live nearby recycling depots, charity shops, and e-waste drop-offs in **${cityLabel}**.`,
            ].join("\n");

      res.json({
        query: cleanQuery,
        cityLabel,
        markdown,
        sources: sources.slice(0, 8),
        fetchedAt: Date.now(),
      });
    } catch (err: unknown) {
      const isAbort = err instanceof Error && err.name === "AbortError";
      console.error("[/api/local-resources error]", err instanceof Error ? err.message : err);
      res.status(isAbort ? 504 : 500).json({
        error: isAbort
          ? "City map search timed out. Please try again."
          : "Could not reach OpenStreetMap right now. Try again in a moment.",
      });
    }
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, "dist");
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get("*", (_req: Request, res: Response) => {
        res.sendFile(path.join(distPath, "index.html"));
      });
    }
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`RECLAIM AI server listening on http://localhost:${PORT}`);
  });
}

createServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
