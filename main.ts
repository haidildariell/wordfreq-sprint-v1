// Top-10 word frequency: single byte scan + open-addressing hash table
// over typed arrays. No per-token string allocation; words are compared
// in place inside the input buffer.
const fs = require('fs');

const inputDir = process.env.INPUT_DIR || '/input';
const outputDir = process.env.OUTPUT_DIR || '/output';

const names = fs.readdirSync(inputDir);
let inName = '';
for (let k = 0; k < names.length; k++) {
  if (names[k].endsWith('.in')) { inName = names[k]; break; }
}
const buf = fs.readFileSync(inputDir + '/' + inName);
const n = buf.length;

// Capacity: power of two sized from the file, capped at 262144 slots
// (distinct words stay well below that, so probing is near one step),
// with a floor for large files whose distinct count is high relative
// to their size. Three typed arrays hold the table: word start offset,
// word hash, and a packed word (length in the low 12 bits, count above
// them; packed === 0 marks an empty slot since real lengths are >= 1).
// A grow-and-rehash safety net keeps the table correct even if the
// distinct count ever exceeds the sizing estimate.
let cap = 1024;
while (cap < (n >> 4) && cap < 262144) cap <<= 1;
if (n >= 700000 && cap < 131072) cap = 131072;
let mask = cap - 1;
let starts = new Int32Array(cap);
let hashes = new Int32Array(cap);
let packed = new Uint32Array(cap);
let used = new Int32Array(cap);
let usedCount = 0;
let growAt = (cap * 0.7) | 0;

function grow() {
  const oldStarts = starts, oldHashes = hashes, oldPacked = packed;
  cap <<= 1;
  mask = cap - 1;
  growAt = (cap * 0.7) | 0;
  starts = new Int32Array(cap);
  hashes = new Int32Array(cap);
  packed = new Uint32Array(cap);
  used = new Int32Array(cap);
  let uc = 0;
  for (let k = 0; k < oldPacked.length; k++) {
    const p = oldPacked[k];
    if (p === 0) continue;
    const h = oldHashes[k];
    let idx = (h ^ (h >>> 15)) & mask;
    while (packed[idx] !== 0) idx = (idx + 1) & mask;
    packed[idx] = p;
    starts[idx] = oldStarts[k];
    hashes[idx] = h;
    used[uc++] = idx;
  }
  usedCount = uc;
}

let i = 0;
while (i < n) {
  // Skip separators: anything that is not a lowercase letter.
  let b = buf[i];
  while (b < 97 || b > 122) {
    i++;
    if (i >= n) break;
    b = buf[i];
  }
  if (i >= n) break;

  const s = i;
  // Polynomial hash, multiplier 37, digits 1..26. For words of up to
  // 6 letters the value stays below 2^31 and is a unique base-37
  // encoding, so hash+length equality already proves word equality.
  // Only the first 16 bytes are hashed in the scan loop; a longer word
  // continues with a plain scan and then mixes its last 16 bytes and
  // its length, so thousand-letter words cost no per-byte hash math.
  // The full byte comparison on a hash+length match below keeps every
  // collision harmless regardless of which bytes were hashed.
  let h = 0;
  while (i < n && i - s < 16) {
    b = buf[i];
    if (b < 97 || b > 122) break;
    h = (h * 37 + (b - 96)) | 0;
    i++;
  }
  if (i - s === 16 && i < n) {
    b = buf[i];
    if (b >= 97 && b <= 122) {
      i++;
      while (i < n) {
        b = buf[i];
        if (b < 97 || b > 122) break;
        i++;
      }
      for (let j = i - 16; j < i; j++) h = (h * 37 + (buf[j] - 95)) | 0;
      h = (h * 37 + (i - s)) | 0;
    }
  }
  const len = i - s;

  let idx = (h ^ (h >>> 15)) & mask;
  for (;;) {
    const p = packed[idx];
    if (p === 0) {
      packed[idx] = len | 4096;
      starts[idx] = s;
      hashes[idx] = h;
      used[usedCount++] = idx;
      if (usedCount >= growAt) grow();
      break;
    }
    if ((p & 4095) === len && hashes[idx] === h) {
      if (len <= 6) { packed[idx] = p + 4096; break; }
      // Longer words: confirm with a full byte comparison so crafted
      // hash collisions can never merge two different words.
      const os = starts[idx];
      let j = 0;
      while (j < len && buf[os + j] === buf[s + j]) j++;
      if (j === len) { packed[idx] = p + 4096; break; }
    }
    idx = (idx + 1) & mask;
  }
}

// Lexicographic byte comparison of two table entries: negative when
// entry a sorts before entry b. A strict prefix sorts first.
function lexCmp(a, bIdx) {
  const as = starts[a], bs = starts[bIdx];
  const al = packed[a] & 4095, bl = packed[bIdx] & 4095;
  const m = al < bl ? al : bl;
  for (let j = 0; j < m; j++) {
    const d = buf[as + j] - buf[bs + j];
    if (d !== 0) return d;
  }
  return al - bl;
}

// Keep the best 10 entries sorted by count desc, then word lex asc.
// Most candidates are rejected by one integer comparison against the
// current 10th count; lex order is only consulted on ties.
const best = [];
for (let u = 0; u < usedCount; u++) {
  const idx = used[u];
  const c = packed[idx] >>> 12;
  if (best.length === 10) {
    const last = best[9];
    const lc = packed[last] >>> 12;
    if (c < lc) continue;
    if (c === lc && lexCmp(idx, last) > 0) continue;
  }
  let pos = best.length;
  while (pos > 0) {
    const prev = best[pos - 1];
    const pc = packed[prev] >>> 12;
    if (pc > c) break;
    if (pc === c && lexCmp(prev, idx) < 0) break;
    pos--;
  }
  best.splice(pos, 0, idx);
  if (best.length > 10) best.length = 10;
}

let out = '';
for (let k = 0; k < best.length; k++) {
  const idx = best[k];
  out += buf.toString('latin1', starts[idx], starts[idx] + (packed[idx] & 4095));
  out += ' ' + (packed[idx] >>> 12) + '\n';
}

const outName = inName.slice(0, -3) + '.out';
fs.writeFileSync(outputDir + '/' + outName, out);
