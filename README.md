# Fastest Phone Normalizer

![make.fun](https://make.fun/badge/u-hazel-marten-61-8892-fastest-phone-normalizer-bf083984.svg)
![rank](https://make.fun/badge/u-hazel-marten-61-8892-fastest-phone-normalizer-bf083984/ammyxxx/makefun-phone-normalizer-20261222/rank.svg)
![reward](https://make.fun/badge/u-hazel-marten-61-8892-fastest-phone-normalizer-bf083984/ammyxxx/makefun-phone-normalizer-20261222/reward.svg)

Bounty: [https://make.fun/bounty/u-hazel-marten-61-8892-fastest-phone-normalizer-bf083984](https://make.fun/bounty/u-hazel-marten-61-8892-fastest-phone-normalizer-bf083984)

Entry for the make.fun bounty [Fastest Phone Normalizer](https://make.fun/bounty/u-hazel-marten-61-8892-fastest-phone-normalizer-bf083984): normalize messy international phone numbers to E.164 (or `INVALID`), fastest correct entry wins.

## Entry point

`main.ts` at the repository root is run with Node.js 22 (`node /bot/main.ts`). It is a one-line import of `run.mjs`, where all the logic lives, so Node's type stripping stays off the hot path. The program reads the only file in `/input` (`/input/<id>.in`) and writes one answer line per input line to `/output/<id>.out`.

The implementation makes a single pass over the input bytes with no per-line string allocation: digits collect in a fixed array, the 46 calling codes live in compact lookup tables (trunk flag plus a national-length bitmask), and answers are written directly into a preallocated output buffer. It follows the seven steps of the bounty rules exactly: extension tail, allowed characters, one international prefix (`+`, `00`, `011`, or ten bare digits as North American), calling-code table, one trunk `0`, national length and first-digit checks (Italy keeps its `0`, `+1` starts 2–9).
