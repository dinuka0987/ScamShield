import { performance } from 'node:perf_hooks';
import { cpus } from 'node:os';
import { analyze, INPUT_LIMITS } from '../src/analysis/analyze.js';

const repeatedLinks = 'See https://offers.example/path. ';
const repeatedRequests = 'Send your OTP. ';
const cases = [
  {
    name: 'Typical credential request',
    input: { text: 'Your account will be blocked. Send your OTP immediately.' },
  },
  {
    name: 'Maximum text, ordinary wording',
    input: { text: 'Your campus library notice. '.repeat(800).slice(0, INPUT_LIMITS.text) },
  },
  {
    name: 'Maximum text, repeated links',
    input: { text: repeatedLinks.repeat(Math.ceil(INPUT_LIMITS.text / repeatedLinks.length)).slice(0, INPUT_LIMITS.text) },
  },
  {
    name: 'Maximum text, repeated credentials',
    input: { text: repeatedRequests.repeat(Math.ceil(INPUT_LIMITS.text / repeatedRequests.length)).slice(0, INPUT_LIMITS.text) },
  },
  {
    name: 'Maximum text, whitespace padding',
    input: { text: ' '.repeat(INPUT_LIMITS.text - 'Send your OTP'.length) + 'Send your OTP' },
  },
  {
    name: 'Oversized text, 1 million units',
    input: { text: 'x'.repeat(1_000_000) },
  },
];

console.log('Runtime', process.version, process.platform, process.arch);
console.log('CPU', cpus()[0]?.model ?? 'unknown');
console.log('Core-only measurements using fictional inputs and 100 samples after 20 warm-up runs.');

const results = [];
for (const scenario of cases) {
  for (let run = 0; run < 20; run++) analyze(scenario.input);
  const samples = [];
  for (let run = 0; run < 100; run++) {
    const start = performance.now();
    analyze(scenario.input);
    samples.push(performance.now() - start);
  }
  samples.sort((a, b) => a - b);
  const middleIndex = samples.length / 2;
  const median = (samples[middleIndex - 1] + samples[middleIndex]) / 2;
  results.push({
    scenario: scenario.name,
    inputLength: scenario.input.text.length,
    medianMs: median.toFixed(3),
    p95Ms: samples[94].toFixed(3),
  });
}
console.table(results);
