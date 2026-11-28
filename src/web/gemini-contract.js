import { INPUT_LIMITS } from '../analysis/analyze.js';

export const AI_LIMITS = Object.freeze({ ...INPUT_LIMITS, imageBytes: 2 * 1024 * 1024, imageEdge: 1600, requestBytes: 3_000_000, responseBytes: 96_000 });
export const AI_LANGUAGES = Object.freeze({ en: 'English', si: 'Sinhala', ta: 'Tamil' });
export const AI_LEVELS = Object.freeze({ strong: 'Strong warning signs', review: 'Review recommended', low: 'No obvious warning signs found. Verify independently.' });
