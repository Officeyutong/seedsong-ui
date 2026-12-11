# Mint synchronization and Listening Room browser verification

Observed December 12, 2026 (Asia/Shanghai). UI revision
`7db3d3ea61f414469323672d572cc0c7fde3230e`. Test URL
`http://127.0.0.1:4000` (the requested localhost service).
Light client package `0.5.5-pr308.fef3c51`.

## Finding

The long wait reproduced. Mint preparation failed after **180.955 seconds**
while finding the Seedsong Cluster. At timeout, the Cluster type script had
scanned through **22996000**, with a captured target of **23356235** and **4
peers**. It still needed to scan **360235** heights. The initial subscription
cursor was **22931556**, covering the inclusive start **22931557**.
Headers had already caught up, while historical script scanning was behind.

The SDK continued scanning after the application query failed. At 197.095
seconds from preparation, its cursor had advanced to **23009000**. This
demonstrates a live but slow historical scan in this run.

[Raw browser state, progress timestamps and 177 log entries](browser-evidence.json)

## What was exercised

A fresh isolated Chromium context was created through browser MCP. Its HTTP
proxy was `http://192.168.15.1:2345`, bypassing localhost and 127.0.0.1.
Initial navigation through the browser's original context failed; explicit
proxy/bypass settings allowed access. Host HTTP requests returned 200 with
COOP same-origin and COEP credentialless. crossOriginIsolated was true.

The Settings UI started the real testnet light client with the release-default
start height and WSS peers. Mint UI and its wallet chooser were inspected.
The context had no funded signing wallet. In the actual page, the application's
`prepareMint` API was invoked with CCC's `SignerCkbScriptReadonly`, a known
public testnet address and a single reference DNA. The actual browser WASM,
database, P2P peers, chain adapter and mint preparation code were used. The
call stopped before funding selection, wallet signing and broadcast.

This reproduces the pre-signing synchronization bottleneck. A new end-to-end
signed mint and confirmation were not tested. The proxy, selected peers and
parallel Listening Room checks affect observed timing. This is one measured
run rather than a throughput guarantee.

## Why synchronization is required

The Spore protocol's burn/create rules do not require every application to use
a light client. Seedsong's current browser architecture chooses to verify data
through P2P. Mint needs the current Cluster and permissions, available wallet
inputs, and a usable public-mint authorization Cell. Finding live Cells safely
requires script history to catch up, including transactions spending old Cells.
An inclusion proof for a Cell's creation alone cannot establish its liveness.

The application currently waits up to 180 seconds for each script query.
`prepareMint` requests the Cluster first, then funding, then public
authorization. Additional subscriptions can begin at the configured historical
start. These serial queries can add more cold-start waiting. The run measured
only the Cluster stage; later stages were not reached.

The main observed bottleneck was SDK historical script synchronization.
Application query ordering and timeout UX amplify its impact. The data does
not isolate a specific upstream SDK defect or prove a universal three-minute
completion bound.

## Options to reduce waiting

These are proposed changes, not fixes implemented by this verification.

- Register the known Cluster and public-authorization scripts on connection and
  wallet locks immediately after wallet selection, reducing serial discovery
  and overlapping work. Measure the resulting scan behavior before promising
  a speedup.
- Retain browser database and subscription cursors across sessions. Display
  individual script readiness before entering transaction preparation. Existing
  code already retains progress; first-time users still need the initial scan.
- Use verified deployment heights for project scripts, and wallet-specific
  history coverage for funds. Setting the wallet start to the chain tip can
  hide valid funds. The existing configured start must be reviewed for older
  wallet funding.
- Profile the pinned SDK's filter/header download, matching and database work,
  and compare upstream fixes and alternative WSS peers under the same test.
  Proxy or peer latency can affect the results.
- A full-node RPC/indexer or wallet-provided transaction service could avoid
  browser-local history scanning, but introduces additional service trust and
  changes the proposal's no-external-API data path. It requires an explicit
  product/scope decision.

Increasing the timeout can reduce premature failure, but does not accelerate
the underlying scan. Current deployment-range progress reaching 100% does not
establish wallet or public-authorization readiness.

## Committee reproduction path

1. Record the deployed URL, revision, browser, wallet type, network/proxy,
   configured start height and whether this is a fresh browser profile.
   Use a separate test profile to measure a cold start.
2. In Settings select Bundled with this website and Load selected source.
   Connect the CKB light client with release-default start **22931557**.
   Open Logs. Retain the individual script cursor and target.
3. In Mint connect an ordinary funded CKB testnet wallet. It needs capacity
   for the 265 CKB record, fee and any required change output. Funds older
   than the configured scan start need appropriate earlier history coverage.
4. Keep Current DNA and enter
   `9a401c07e8553fa2710c0000000000000209b62d000000000000000000000000`.
   Click Prepare 1 record and start timing. Record each current step.
5. If the query times out, export logs and keep the client connected. Record
   script name, cursor, target and peer count. Repeat preparation in the same
   profile once the relevant scripts catch up. This separates cold and warm
   measurements. This verification has reproduced the cold failure; it has
   not established a repaired or successful warm path.
6. Only after a complete preview, inspect DNA, destination, capacity and fee.
   Approve Sign and mint in the wallet. Distinguish queued locally from
   committed. Check confirmation and record the tx hash, then find and play
   the Spore in Gallery.
7. Preserve application logs and Network/WS evidence. A finite sync wait and
   a confirmed mint in the repaired build are required before calling the
   committee's Mint issue fixed.

## Listening Room checks

The browser generated SVG covers and a WAV locally. **14 blob-backed images**
and a blob-backed audio element with **readyState 4** were observed. Rating a
track using its visible four-star label worked. A comment and rating persisted
when the room opened in a second tab in the same isolated context. Downloaded
Markdown included **1/100 rated**, **4/5**, DNA and the comment.

The sample comment explicitly marked this as synthetic browser verification.
It is excluded from community listening statistics. Forced automation clicks on
MUI's visually hidden radio input failed; clicking its visible label worked.

## Feedback and M4 evidence

Use [the shareable invitation](listening-invitation.md) after adding the tested
public deployment URL. Listeners should rate several randomly ordered tracks,
report completion, describe favorite/least-favorite tracks and reasons, indicate
minting interest, and optionally discuss Remix/Ensemble collection interest.
They can export Markdown or copy a forum reply and post manually.

Summarize participant/track/rating counts, missing answers, average scores,
per-track low-score fraction and minting interest. The proposal targets are
mean score at least 3.5/5, at most 10% tracks with mean score at most 2, and at
least 30% interested in minting. Report actual results even when targets are
missed. Summarize recurring feedback and resulting changes. Generated tracks
and synthetic tests do not constitute real listener feedback. Browser IDs
support deduplicating exports but cannot establish unique people.


## Local optimization follow-up

The application now registers the published Cluster and public authorization
scripts at light-client startup. On wallet selection it registers the wallet
locks in the same subscription batch. Mint preparation waits for all required
scripts concurrently, with individual wait-tracker entries, instead of starting
each historical query only after the previous query finishes.

The explicit Mint preflight remains cancellable after three minutes. Ordinary
bounded chain queries retain their existing timeouts. Cancel preparation in the
modal ends the request while preserving background scan state. No early unspent
Cell result is accepted before synchronization completes.

New regression checks cover deduplicated batch registration, preservation of
warm cursors and rewinding only when the requested history moves earlier.
66 UI unit tests and the production build pass. The pinned light-client SDK
itself has not been changed.

Browser observations in the optimized fresh context:
- At 101.771 s, three scripts were registered and advancing concurrently.
- At 248.433 s, preparation was still waiting (with no three-minute timeout);
  all three script cursors were approximately 23083693.
- At 322.453 s, all three cursors were 23128000.
- At 369.936 s, aborting preparation removed all three active wait entries;
  the client stayed running and retained cursor 23164000.
- Retrying immediately started at approximately 23165000–23166000 with the
  same three subscriptions. It did not restart at 22931556.

These observations confirm overlap, cancellation and scan continuity. The
initial scan remains slow, and no universal completion-time guarantee is made.
[Rewritten committee response](committee-reply-optimized.zh.md) and
[shareable listening invitation](listening-invitation-optimized.md) are local
drafts pending deployment/version confirmation.


The resumed scan subsequently completed. At **664.620 seconds** from the first
optimized preparation start, all requested history was ready (including the
deliberate cancellation and immediate retry). The resumed preparation passed
Cluster lookup/liveness, release/permission checks, wallet funding lookup and
authorization Cell lookup, then stopped at
`Signer.prepareTransaction not implemented`: the diagnostic signer is read-only.
A complete transaction preview, signing, broadcast and confirmation were not
validated in this run.

Once the indexes had caught up, another synchronization-readiness check took
**14.262 seconds**. This measures the wait for all three scripts to reach the
new captured target, not the entire mint workflow.

[Optimized browser measurements and progress](optimized-browser-evidence.json).
The cold and resumed run is not directly comparable to a complete old-version
mint, which had timed out early. It establishes overlap and progress retention,
not a measured end-to-end speedup or a three-minute cold-start guarantee.
