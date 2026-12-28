import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
export const ROOT_DIR = path.resolve(__dirname, '..', '..');
export const SERVER_DIR = path.resolve(__dirname, '..');
export const DATA_DIR = process.env.DATA_DIR
  ? path.resolve(process.env.DATA_DIR)
  : path.join(SERVER_DIR, 'data');
export const DATA_FILE = path.join(DATA_DIR, 'db.json');
export const UPLOADS_DIR = process.env.UPLOADS_DIR
  ? path.resolve(process.env.UPLOADS_DIR)
  : path.join(SERVER_DIR, 'uploads');

dotenv.config({ path: path.join(ROOT_DIR, '.env') });

export const config = {
  port: Number(process.env.PORT || 5000),
  nodeEnv: process.env.NODE_ENV || 'development',
  clientUrl: process.env.CLIENT_URL || 'http://localhost:5173',
  jwtSecret:
    process.env.JWT_SECRET ||
    'cartpilot-local-dev-secret-please-set-JWT_SECRET-in-env-file',
  geminiApiKey: (process.env.GEMINI_API_KEY || '').trim(),
  geminiModel: (process.env.GEMINI_MODEL || 'gemini-2.0-flash').trim(),
  openaiApiKey: (process.env.OPENAI_API_KEY || '').trim(),
  openaiModel: (process.env.OPENAI_MODEL || 'gpt-4o-mini').trim(),
  openaiWhisperModel: (process.env.OPENAI_WHISPER_MODEL || 'whisper-1').trim(),
  razorpayKeyId: (process.env.RAZORPAY_KEY_ID || '').trim(),
  razorpayKeySecret: (process.env.RAZORPAY_KEY_SECRET || '').trim(),
};

export function getCapabilities() {
  const hasGemini = Boolean(config.geminiApiKey);
  const hasOpenAI = Boolean(config.openaiApiKey);
  const hasRazorpay = Boolean(config.razorpayKeyId && config.razorpayKeySecret);
  return {
    llmProvider: hasGemini ? 'gemini' : hasOpenAI ? 'openai' : 'deterministic',
    llmEnhanced: hasGemini || hasOpenAI,
    visionEnhanced: hasGemini || hasOpenAI,
    whisperAvailable: hasOpenAI,
    razorpayEnabled: hasRazorpay,
    razorpayKeyId: hasRazorpay ? config.razorpayKeyId : null,
    demoPaymentEnabled: true,
    voiceBrowserSupported: true,
  };
}
