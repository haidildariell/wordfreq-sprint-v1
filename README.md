# Word Frequency Sprint — Top 10

Entry for the make.fun bounty
[u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636](https://make.fun/bounty/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636):
read the single `/input/<id>.in` file, write the 10 most frequent
lowercase words to `/output/<id>.out` as `<word> <count>` lines,
ordered by count descending, then word lexicographically ascending.
Ranked by lowest CPU time.

[![make.fun bounty](https://make.fun/badge/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636.svg)](https://make.fun/bounty/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636)
[![rank](https://make.fun/badge/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636/haidildariell/wordfreq-sprint-v1/rank.svg)](https://make.fun/bounty/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636)
[![reward](https://make.fun/badge/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636/haidildariell/wordfreq-sprint-v1/reward.svg)](https://make.fun/bounty/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636)

Bounty page: https://make.fun/bounty/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636

## Approach

`main.ts` (plain JavaScript, Node stdlib only) makes one pass over the
input buffer and counts words in a hand-rolled open-addressing hash
table stored in three typed arrays: word start offset, word hash, and
a packed length+count word. No string is allocated per token; words
are compared in place inside the input buffer.

- Hash: polynomial, multiplier 37, digits 1..26. For words up to 6
  letters the value is a unique base-37 encoding, so hash+length
  equality already proves word equality and no byte comparison runs.
- Longer words confirm a hash+length match with a full byte
  comparison, so crafted hash collisions can never merge two
  different words.
- Only the first 16 bytes are hashed during the scan. A longer word
  continues with a plain scan and then mixes its last 16 bytes and
  its length, so thousand-letter words (including families sharing a
  long common prefix) cost no per-byte hash math, while the tail mix
  still separates prefix-sharing relatives.
- Table capacity is a power of two sized from the file (capped at
  262144 slots, with a floor for large high-distinct files) plus a
  grow-and-rehash safety net, keeping probing near one step.
- The top 10 are selected from the list of occupied slots; most
  candidates are rejected by one integer comparison against the
  current 10th count, and lexicographic order is consulted only on
  ties, which keeps the tie-at-10th-place rule exact.

## Local benchmark

Core counting time per run (warm, interleaved reps, this VM; Node
startup excluded), against a Map-based reference implementation
(latin1 string, slice per token, `Map` counting):

| Input | This entry | Map reference |
| --- | --- | --- |
| practice example, 1.37 MB | ~11-13 ms | ~36-39 ms |
| Zipf prose-like, ~4.15 MB | ~31-35 ms | ~99-109 ms |
| 88k distinct, ~3.44 MB | ~29-30 ms | ~101-120 ms |
| 3000-letter word family, ~3.9 MB | ~13-14 ms | ~28-30 ms |

Correctness was checked against all public kit examples (clean diff)
and a naive brute-force implementation on generated cases covering
ties at 10th place, prefix lexicographic order, 3000-letter words,
counts above 131072, mixed whitespace, missing trailing newline,
fewer than 10 distinct words, and empty input.

## Run

```sh
node main.ts
```

Reads `/input/<id>.in`, writes `/output/<id>.out`. For local testing
the directories can be overridden with the `INPUT_DIR` and
`OUTPUT_DIR` environment variables.

## License

MIT — see `LICENSE`.
