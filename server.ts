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
Context city: ${typeof cityName === "string" ? cityName : "City A (Strict)"}.`;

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
      const status =
        message.includes("API_KEY_INVALID") || message.includes("PERMISSION_DENIED")
          ? 403
          : message.includes("RESOURCE_EXHAUSTED") || message.includes("429")
          ? 429
          : 500;
      res.status(status).json({ error: message });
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
