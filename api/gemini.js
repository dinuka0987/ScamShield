// Vercel bundles this server-only entry and its imports, never the API key.
export { geminiHandler as default } from '../src/server/gemini.js';
export const maxDuration = 30;
