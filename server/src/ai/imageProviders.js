// Pluggable Image Understanding Provider Registry
// Allows swapping vision / embedding backends cleanly without touching routes or UI.

import { config } from '../config.js';
import { analyzeImageWithLlm } from './llmClient.js';

export function getActiveImageProviders() {
  const providers = ['local-perceptual-v3', 'local-mobilenet-v2-embedding'];
  if (config.geminiApiKey) providers.unshift('gemini-vision');
  else if (config.openaiApiKey) providers.unshift('openai-vision');
  return providers;
}

const VISION_CLASSIFY_PROMPT = `You are a product recognition engine for an e-commerce platform.
Identify the PRIMARY shopping object in this image (ignore irrelevant background clutter).
Available catalogue categories:
laptops, smartphones, tablets, monitors, keyboards, mice, webcams, chairs, docks,
audio, watches, accessories, mens-fashion, womens-fashion, ethnic-wear, footwear,
bags-luggage, jewellery, sunglasses, beauty, fragrances, home-furniture, home-decor,
kitchen, sports-fitness, groceries, automotive.

Important rules:
- Phone covers/cases belong in "accessories" with productType "phone_cover" (NEVER confuse with purses, wallets, or mailboxes!).
- Wallets, purses, handbags, backpacks belong in "bags-luggage".
- If the image shows an object NOT sold in the categories above (e.g. a mailbox, fire hydrant, animal, street sign, building), set "isOutOfCatalogue": true and "category": "unknown".

Respond ONLY valid JSON:
{
  "category": string,
  "productType": string,
  "objectName": string,
  "primaryColor": string,
  "attributes": string[],
  "keywords": string[],
  "isOutOfCatalogue": boolean,
  "confidence": number
}`;

export async function runVisionProvider({ base64, mimeType }) {
  if (!base64 || !mimeType) return null;
  if (!config.geminiApiKey && !config.openaiApiKey) return null;

  try {
    const parsed = await analyzeImageWithLlm({
      base64,
      mimeType,
      prompt: VISION_CLASSIFY_PROMPT,
    });
    if (!parsed || typeof parsed !== 'object') return null;
    return {
      provider: config.geminiApiKey ? 'gemini-vision' : 'openai-vision',
      category: String(parsed.category || 'unknown').toLowerCase(),
      productType: String(parsed.productType || '').toLowerCase(),
      objectName: String(parsed.objectName || ''),
      primaryColor: String(parsed.primaryColor || '').toLowerCase(),
      attributes: Array.isArray(parsed.attributes) ? parsed.attributes.map((a) => String(a).toLowerCase()) : [],
      keywords: Array.isArray(parsed.keywords) ? parsed.keywords.map((k) => String(k).toLowerCase()) : [],
      isOutOfCatalogue: Boolean(parsed.isOutOfCatalogue),
      confidence: Math.min(1, Math.max(0, Number(parsed.confidence) || 0.8)),
    };
  } catch {
    return null;
  }
}
