// Fastest Phone Normalizer: one pass over the input bytes, no per-line
// strings. Digits of the current line collect in a fixed array; the answer
// is written straight into a preallocated output buffer.
//
// A line is read in the seven steps of the rules: drop a well-formed
// extension tail, reject characters that are not digits / one leading + /
// noise, take at most one international prefix (+, 00 or 011; ten bare
// digits starting 2-9 are North American), match a calling code from the
// 46-code table, drop one trunk 0 where the table has one, then check the
// national number's length and first digit (Italy keeps its 0, +1 starts
// 2-9). Anything else is INVALID.
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';

// Calling-code table as [code, trunk 0?, national-length mask] triples.
// Mask bit (length - 6) is set for each allowed national length 6..11.
const TABLE = [
  1, 0, 16, 20, 1, 28, 27, 1, 8, 30, 0, 16, 31, 1, 8, 32, 1, 12,
  33, 1, 8, 34, 0, 8, 39, 0, 63, 40, 1, 8, 41, 1, 8, 44, 1, 24,
  45, 0, 4, 46, 1, 14, 47, 0, 4, 48, 0, 8, 49, 1, 63, 51, 1, 12,
  52, 0, 16, 55, 1, 48, 56, 0, 8, 60, 1, 28, 61, 1, 8, 64, 1, 28,
  65, 0, 4, 66, 1, 12, 81, 1, 24, 82, 1, 28, 84, 1, 24, 86, 1, 48,
  90, 1, 16, 91, 1, 16, 92, 1, 24, 94, 1, 8, 212, 1, 8, 234, 1, 20,
  254, 1, 8, 351, 0, 8, 353, 1, 14, 380, 1, 8, 420, 0, 8, 852, 0, 4,
  886, 1, 12, 966, 1, 8, 971, 1, 12, 972, 1, 12,
];
// Packed info per code: length mask | trunk<<6 | may-start-0<<7 |
// must-start-2-9<<8. Two-digit codes index BY2, three-digit codes BY3;
// code 1 is the only one-digit code. No code begins with another.
const BY2 = new Int32Array(100);
const BY3 = new Int32Array(1000);
let INFO1 = 0;
for (let i = 0; i < TABLE.length; i += 3) {
  const code = TABLE[i];
  let info = TABLE[i + 2] | (TABLE[i + 1] << 6);
  if (code === 39) info |= 128; // Italy: national number may start with 0
  if (code === 1) info |= 256; // North America: must start 2-9
  if (code < 10) INFO1 = info;
  else if (code < 100) BY2[code] = info;
  else BY3[code] = info;
}

let inPath = process.argv[2];
let outPath = process.argv[3];
if (!inPath) {
  const name = readdirSync('/input')[0];
  inPath = '/input/' + name;
  outPath = '/output/' + (name.endsWith('.in') ? name.slice(0, -3) + '.out' : name + '.out');
}
const buf = readFileSync(inPath);
const len = buf.length;
// Worst case is an empty line: 1 input byte -> "INVALID\n" (8 bytes).
const out = Buffer.allocUnsafe(len * 8 + 16);
let o = 0;

const digits = new Uint8Array(72); // ASCII digits of the current line
let count = 0; // digits collected
let plus = 0; // a + was seen (before any digit)
let bad = 0; // line already known INVALID

function writeInvalid() {
  out[o++] = 73; out[o++] = 78; out[o++] = 86; out[o++] = 65;
  out[o++] = 76; out[o++] = 73; out[o++] = 68; out[o++] = 10;
}

// Settle the current line and reset the per-line state.
function finish() {
  const cnt = count, pl = plus, bd = bad;
  count = 0; plus = 0; bad = 0;
  if (bd || cnt === 0) { writeInvalid(); return; }
  let s = 0; // index where the calling code starts
  if (!pl) {
    if (digits[0] === 48) { // leading 0: only 00 or 011 may follow
      if (cnt > 1 && digits[1] === 48) s = 2;
      else if (cnt > 2 && digits[1] === 49 && digits[2] === 49) s = 3;
      else { writeInvalid(); return; }
    } else if (cnt === 10 && digits[0] > 49) {
      // Ten bare digits starting 2-9: North American national number.
      out[o++] = 43; out[o++] = 49;
      for (let i = 0; i < 10; i++) out[o++] = digits[i];
      out[o++] = 10;
      return;
    }
  }
  const n = cnt - s;
  if (n < 8 || n > 14) { writeInvalid(); return; }
  let info, codeLen;
  if (digits[s] === 49) { info = INFO1; codeLen = 1; }
  else {
    const v2 = (digits[s] - 48) * 10 + digits[s + 1] - 48;
    info = BY2[v2]; codeLen = 2;
    if (!info) { info = BY3[v2 * 10 + digits[s + 2] - 48]; codeLen = 3; }
  }
  if (!info) { writeInvalid(); return; }
  let ns = s + codeLen; // index where the national number starts
  if ((info & 64) && ns < cnt && digits[ns] === 48) ns++; // one trunk 0
  const natLen = cnt - ns;
  if (natLen < 6 || natLen > 11 || !((info >> (natLen - 6)) & 1)) {
    writeInvalid(); return;
  }
  const first = digits[ns];
  if ((first === 48 && !(info & 128)) || ((info & 256) && first < 50)) {
    writeInvalid(); return;
  }
  out[o++] = 43; // '+'
  for (let i = s; i < s + codeLen; i++) out[o++] = digits[i];
  for (let i = ns; i < cnt; i++) out[o++] = digits[i];
  out[o++] = 10;
}

// Validate an extension tail starting at i (first letter or # of the line):
// marker (x, ext, ext., extension, #, any case), blanks, 1-6 digits,
// blanks, end of line. Sets bad on any other shape. Returns the index of
// the line's LF, or len at end of file.
function tail(i) {
  let p = i;
  const c = buf[p];
  if (c === 35 || (c | 32) === 120) p++; // '#' or 'x'
  else if ((c | 32) === 101 && (buf[p + 1] | 32) === 120 && (buf[p + 2] | 32) === 116) {
    p += 3; // 'ext'
    if (buf[p] === 46) p++; // 'ext.'
    else if ((buf[p] | 32) === 101) { // must complete 'extension'
      if ((buf[p + 1] | 32) === 110 && (buf[p + 2] | 32) === 115 &&
          (buf[p + 3] | 32) === 105 && (buf[p + 4] | 32) === 111 &&
          (buf[p + 5] | 32) === 110) p += 6;
      else bad = 1;
    }
  } else bad = 1;
  if (!bad) {
    while (p < len && (buf[p] === 32 || buf[p] === 9)) p++;
    let extDigits = 0;
    while (p < len && buf[p] >= 48 && buf[p] <= 57) { extDigits++; p++; }
    if (extDigits < 1 || extDigits > 6) bad = 1;
    else {
      while (p < len && (buf[p] === 32 || buf[p] === 9)) p++;
      if (p < len && buf[p] === 13) p++; // CR of a CR LF line end
      if (p < len && buf[p] !== 10) bad = 1;
    }
  }
  while (p < len && buf[p] !== 10) p++;
  return p;
}

// Byte classes for the scan: 1 digit, 2 noise (space, tab, hyphen, dot,
// slash, brackets), 3 LF, 4 '+', 5 letter or '#' (extension tail starts),
// 6 CR, 0 anything else (INVALID). One table lookup per byte instead of a
// chain of comparisons.
const CLS = new Uint8Array(256);
for (let c = 48; c <= 57; c++) CLS[c] = 1;
for (const c of [32, 9, 45, 46, 47, 40, 41]) CLS[c] = 2;
CLS[10] = 3; CLS[43] = 4; CLS[13] = 6; CLS[35] = 5;
for (let c = 65; c <= 90; c++) CLS[c] = 5;
for (let c = 97; c <= 122; c++) CLS[c] = 5;

let lineStart = 0;
for (let i = 0; i < len; i++) {
  const c = buf[i];
  const k = CLS[c];
  if (k === 1) digits[count++] = c; // overlong runs overflow harmlessly:
  // the typed array drops stores past its end and finish() rejects by count
  else if (k === 2) { /* noise */ }
  else if (k === 3) { finish(); lineStart = i + 1; }
  else if (k === 4) { if (plus || count > 0) bad = 1; plus = 1; }
  else if (k === 5) { i = tail(i); finish(); lineStart = i + 1; }
  else if (k === 6) { if (i + 1 < len && buf[i + 1] !== 10) bad = 1; }
  else bad = 1;
}
if (lineStart < len) finish(); // last line without its LF

writeFileSync(outPath, out.subarray(0, o));
