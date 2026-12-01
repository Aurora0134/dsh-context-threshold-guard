# Context threshold

This plugin gives the conversation a user-set context threshold, with one
switch that applies immediately.

## What it does

- **Context threshold**: once a session passes the threshold you set, older
  history is compacted automatically and the conversation continues.
  Built-in automatic compaction takes priority only while it is enabled:
  when its trigger point arrives first, the built-in policy handles it, and
  this plugin only adds an earlier, lower trigger point. With automatic
  compaction turned off, the manual threshold still works. Adjust the
  threshold and the keep ratio from the Context control in the composer.
- **Keep ratio**: the cap on verbatim recent conversation per compaction,
  40% of the threshold by default. Stops are 0%, 5%, 10%, 20%, and 40%, with
  exact input from 0 to 0.8; 0% matches manual /compact: only the newest
  message stays verbatim, the rest goes into the summary. The retained
  amount follows the compaction policy's per-model configuration first and
  is always capped by the keep ratio. The control also shows a per-pass
  estimate: with a known model window it projects the retained amount and
  the removed share from the current usage; with an unknown window it
  estimates from the keep ratio alone. The actual retained amount varies
  with summary size and compaction range.

## How to use

Open Settings → Context threshold; the switch controls the capability. The
same page is reachable from this plugin's entry in the Plugins sidebar.

A change applies immediately: with the switch off, the Context control
leaves the composer and compaction no longer triggers at the manual
threshold.

The threshold can also be fixed in the profile's patch layer; see the
configuration table in the README.

## Boundaries

- A compaction costs one extra model call.
- While built-in automatic compaction is enabled, a trigger point that
  arrives first is handled by the built-in policy; with it off, the manual
  threshold still fires.
- The retained amount and removed share shown in the panel are estimates:
  with a known model window they follow the built-in compaction's default
  retention (16% of the window), with an unknown window the keep ratio
  alone; the actual retained amount varies with summary size and compaction
  range.
- The 0% stop is an automatic manual /compact: after it, only the newest
  message stays verbatim and recent continuity rides entirely on the
  summary; use with care on long tasks.
- The exact-input ceiling of 0.8 interacts with the minimum amount worth
  one compaction (about 2048 tokens): at a low threshold (below roughly 10k
  tokens) a high ratio can leave too little to compact, and that firing is
  skipped.
