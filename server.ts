import 'dotenv/config';
import express, { type Request, type Response, type NextFunction } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';
import { createRemoteJWKSet, jwtVerify } from 'jose';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

interface FirebaseAppletConfig {
  projectId: string;
}

const configPath = path.resolve(__dirname, 'firebase-applet-config.json');
const firebaseConfig: FirebaseAppletConfig = JSON.parse(fs.readFileSync(configPath, 'utf-8'));

const JWKS = createRemoteJWKSet(
  new URL('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com')
);

interface AuthenticatedRequest extends Request {
  authUid?: string;
  authEmail?: string;
}

async function requireFirebaseAuth(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Invalid authentication token.' });
    return;
  }

  try {
    const { payload } = await jwtVerify(token, JWKS, {
      issuer: `https://securetoken.google.com/${firebaseConfig.projectId}`,
      audience: firebaseConfig.projectId,
    });

    if (!payload.sub || typeof payload.sub !== 'string') {
      res.status(401).json({ error: 'Invalid user subject in token.' });
      return;
    }

    if (payload.email_verified !== true) {
      res.status(403).json({ error: 'Verified email address required.' });
      return;
    }

    req.authUid = payload.sub;
    req.authEmail = typeof payload.email === 'string' ? payload.email : undefined;
    next();
  } catch (err) {
    console.error('Firebase token verification failed:', err);
    res.status(401).json({ error: 'Session expired or invalid. Please sign in again.' });
  }
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/gif',
]);

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json({ limit: '15mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  // AI Packaging & Invoice Scanner Endpoint
  app.post('/api/ai/scan-document', requireFirebaseAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { imageBase64, mimeType, mode } = req.body as {
        imageBase64?: unknown;
        mimeType?: unknown;
        mode?: unknown;
      };

      if (typeof imageBase64 !== 'string' || imageBase64.length < 20 || imageBase64.length > 14_000_000) {
        res.status(400).json({ error: 'A valid image payload is required.' });
        return;
      }

      if (typeof mimeType !== 'string' || !ALLOWED_MIME_TYPES.has(mimeType.toLowerCase())) {
        res.status(400).json({ error: 'Unsupported image format. Please upload JPEG, PNG, or WebP.' });
        return;
      }

      const scanMode = mode === 'invoice' || mode === 'packaging' ? mode : 'auto';
      const ai = getGeminiClient();

      const prompt = `Analyze this pharmacy document or medicine package image (scan mode: ${scanMode}).
1. Determine whether this image is a supplier "invoice" (purchase bill / packing slip / receipt) or medicine "packaging" (tablet blister strip, box, bottle, or label).
2. Extract every medicine item visible. For packaging, usually 1 item; for an invoice, extract all medicine line items.
3. For each item, use OCR to extract:
   - name: Medicine brand/generic name and strength (e.g., "Paracetamol 500mg").
   - activeIngredient: Active pharmaceutical ingredient if visible, else null.
   - category: Therapeutic category (e.g., "Analgesic", "Antibiotic", "Antihistamine", "Cardiovascular", "Antidiabetic", "Vitamin/Supplement", "Other").
   - batchNumber: Batch / Lot number if clearly printed, else null.
   - mfgDate: Manufacturing date in YYYY-MM-DD format if printed (if Month/Year only, use day 01), else null.
   - expiryDate: Expiry date in YYYY-MM-DD format ONLY if explicitly printed on the invoice or packaging (if Month/Year only like 08/2027, use last day of that month like 2027-08-31). If no expiry date is printed or legible, you MUST return null.
   - hasExpiryDate: true ONLY when expiryDate is clearly printed and extracted, false otherwise.
   - barcode: Numeric/alphanumeric barcode/EAN/UPC if printed, else null.
   - quantity: Integer unit/pack quantity if stated on invoice or packaging, else null.
   - unitPrice: Unit price number if stated on invoice or packaging, else null.
   - uncertainFields: Array of field names that are missing, blurry, or require manual/barcode verification.

CRITICAL RULE: NEVER invent, guess, or fabricate missing expiry dates, batch numbers, manufacturing dates, barcodes, or quantities. Return null for any field not clearly readable in the image.`;

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: {
          parts: [
            {
              inlineData: {
                mimeType: mimeType.toLowerCase() === 'image/jpg' ? 'image/jpeg' : mimeType.toLowerCase(),
                data: imageBase64,
              },
            },
            { text: prompt },
          ],
        },
        config: {
          systemInstruction:
            'You are a strict clinical pharmacy OCR and packaging extraction assistant. Extract only verifiable text visible in the image and never hallucinate expiry dates or batch numbers.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              documentType: {
                type: Type.STRING,
                description: 'Either "invoice" or "packaging".',
              },
              supplierName: { type: Type.STRING, nullable: true },
              supplierContact: { type: Type.STRING, nullable: true },
              invoiceNumber: { type: Type.STRING, nullable: true },
              invoiceDate: { type: Type.STRING, nullable: true },
              items: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    name: { type: Type.STRING },
                    activeIngredient: { type: Type.STRING, nullable: true },
                    category: { type: Type.STRING, nullable: true },
                    batchNumber: { type: Type.STRING, nullable: true },
                    mfgDate: { type: Type.STRING, nullable: true },
                    expiryDate: { type: Type.STRING, nullable: true },
                    hasExpiryDate: { type: Type.BOOLEAN },
                    barcode: { type: Type.STRING, nullable: true },
                    quantity: { type: Type.INTEGER, nullable: true },
                    unitPrice: { type: Type.NUMBER, nullable: true },
                    uncertainFields: {
                      type: Type.ARRAY,
                      items: { type: Type.STRING },
                    },
                  },
                  required: ['name', 'hasExpiryDate', 'uncertainFields'],
                },
              },
            },
            required: ['documentType', 'items'],
          },
        },
      });

      const rawText = (response.text ?? '{}').trim();
      const parsed = JSON.parse(rawText);
      res.json(parsed);
    } catch (err) {
      console.error('AI scan-document error:', err);
      const message = err instanceof Error ? err.message : 'Failed to analyze image.';
      res.status(500).json({ error: message });
    }
  });

  // AI Stock Monitoring, Expiry Prediction & Seasonal Reorder Recommendations
  app.post('/api/ai/inventory-insights', requireFirebaseAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { medicines, sales, expiryAlertDays } = req.body as {
        medicines?: unknown;
        sales?: unknown;
        expiryAlertDays?: unknown;
      };

      if (!Array.isArray(medicines) || !Array.isArray(sales)) {
        res.status(400).json({ error: 'Valid medicines and sales arrays are required.' });
        return;
      }

      const alertDays = typeof expiryAlertDays === 'number' && expiryAlertDays > 0 ? expiryAlertDays : 30;
      const safeMedicines = medicines.slice(0, 120);
      const safeSales = sales.slice(0, 250);

      if (safeMedicines.length === 0) {
        res.json({
          summary: 'Add medicine batches to generate AI stockout forecasts and reorder recommendations.',
          stockoutForecasts: [],
          expiryRecommendations: [],
        });
        return;
      }

      const ai = getGeminiClient();
      const todayIso = new Date().toISOString().slice(0, 10);

      const prompt = `Today is ${todayIso}. Expiry warning threshold is ${alertDays} days.
Analyze this pharmacy's real inventory batches and recent sales history:
Medicines: ${JSON.stringify(safeMedicines)}
Recent Sales: ${JSON.stringify(safeSales)}

Provide:
1. summary: Concise 1-2 sentence overview of urgent stockout risks, seasonal demand shifts, and expiry actions.
2. stockoutForecasts: Up to 8 priority medicines likely to run low or stock out soon based on remaining quantity, minStockLevel, and sales velocity/seasonal trends. For each, compute realistic suggestedReorderQty (integer >= 1) and brief rationale.
3. expiryRecommendations: Up to 8 non-expired or newly expired batches within ${alertDays} days of expiry, with specific clearance/rotation recommendations.`;

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          systemInstruction:
            'You are a pharmacy operations analyst. Ground all numbers strictly in the provided inventory and sales payloads.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              summary: { type: Type.STRING },
              stockoutForecasts: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    medicineId: { type: Type.STRING },
                    medicineName: { type: Type.STRING },
                    daysUntilStockout: { type: Type.INTEGER },
                    riskLevel: { type: Type.STRING },
                    suggestedReorderQty: { type: Type.INTEGER },
                    seasonalTrendNote: { type: Type.STRING },
                    rationale: { type: Type.STRING },
                  },
                  required: [
                    'medicineId',
                    'medicineName',
                    'daysUntilStockout',
                    'riskLevel',
                    'suggestedReorderQty',
                    'seasonalTrendNote',
                    'rationale',
                  ],
                },
              },
              expiryRecommendations: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    medicineId: { type: Type.STRING },
                    medicineName: { type: Type.STRING },
                    batchNumber: { type: Type.STRING },
                    daysToExpiry: { type: Type.INTEGER },
                    actionRecommendation: { type: Type.STRING },
                  },
                  required: ['medicineId', 'medicineName', 'batchNumber', 'daysToExpiry', 'actionRecommendation'],
                },
              },
            },
            required: ['summary', 'stockoutForecasts', 'expiryRecommendations'],
          },
        },
      });

      const rawText = (response.text ?? '{}').trim();
      const parsed = JSON.parse(rawText);
      res.json(parsed);
    } catch (err) {
      console.error('AI inventory-insights error:', err);
      const message = err instanceof Error ? err.message : 'Failed to generate AI inventory insights.';
      res.status(500).json({ error: message });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`MediStock AI server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
