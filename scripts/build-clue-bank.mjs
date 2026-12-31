import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { pipeline } from '@huggingface/transformers';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const bankPath = path.join(__dirname, 'clue-bank.json');
const outDir = path.join(rootDir, 'public', 'clue-bank');

const rawPhrases = JSON.parse(fs.readFileSync(bankPath, 'utf8'));
// Deduplicate case-insensitively while preserving casing
const seen = new Set();
const phrases = [];
for (const p of rawPhrases) {
  const clean = String(p).trim();
  const key = clean.toLowerCase();
  if (!clean || seen.has(key)) continue;
  seen.add(key);
  phrases.push(clean);
}

console.log(`Embedding ${phrases.length} clue phrases with Xenova/bge-small-en-v1.5 (q8)...`);
const extractor = await pipeline('feature-extraction', 'Xenova/bge-small-en-v1.5', { dtype: 'q8' });

const DIM = 384;
const scales = new Float32Array(phrases.length);
const vecs = new Int8Array(phrases.length * DIM);

const BATCH = 32;
for (let i = 0; i < phrases.length; i += BATCH) {
  const slice = phrases.slice(i, i + BATCH);
  const outs = await Promise.all(
    slice.map(text => extractor(text, { pooling: 'mean', normalize: true }))
  );

  for (let j = 0; j < slice.length; j++) {
    const idx = i + j;
    const data = outs[j].data;
    let maxAbs = 0;
    for (let d = 0; d < DIM; d++) {
      const a = Math.abs(data[d]);
      if (a > maxAbs) maxAbs = a;
    }
    const scale = maxAbs > 0 ? maxAbs / 127 : 1;
    scales[idx] = scale;
    const offset = idx * DIM;
    for (let d = 0; d < DIM; d++) {
      vecs[offset + d] = Math.max(-127, Math.min(127, Math.round(data[d] / scale)));
    }
  }
  process.stdout.write(`\r  Embedded ${Math.min(i + BATCH, phrases.length)} / ${phrases.length}`);
}
console.log('');

fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, 'phrases.json'), JSON.stringify(phrases));
fs.writeFileSync(path.join(outDir, 'bge-small-scales.f32'), Buffer.from(scales.buffer));
fs.writeFileSync(path.join(outDir, 'bge-small-vecs.i8'), Buffer.from(vecs.buffer));

if (extractor.dispose) await extractor.dispose();

console.log(`Saved to ${outDir}:`);
console.log(`  phrases.json:        ${(fs.statSync(path.join(outDir, 'phrases.json')).size / 1024).toFixed(1)} KB`);
console.log(`  bge-small-scales.f32:${(fs.statSync(path.join(outDir, 'bge-small-scales.f32')).size / 1024).toFixed(1)} KB`);
console.log(`  bge-small-vecs.i8:   ${(fs.statSync(path.join(outDir, 'bge-small-vecs.i8')).size / 1024).toFixed(1)} KB`);
console.log(`  count=${phrases.length}, dim=${DIM}`);
