# Committee follow-up: minting, JoyID and navigation

## Connection changes

The default `/` entry now uses **Fast connection**: the public testnet node at
`https://testnet.ckb.dev/`. Settings accepts a custom HTTP(S) node with indexer
methods and browser CORS support. Wallet keys and signatures stay in the wallet.
SVG and audio still run locally in the music Worker.

Fast mode avoids the browser's initial script-history scan. It trusts the chosen
node for chain status and liveness; it does not provide local P2P verification.
This is an explicit change from the previous P2P-only default and should be
reported when discussing milestone requirements.

Locally verified P2P remains available under Settings → Connection → P2P → Apply
and reload (`/p2p/`). It does not silently fall back to RPC. First-time P2P scans
can still take minutes. This change does **not** accelerate the light-client
protocol itself.

## JoyID

The former global `Cross-Origin-Opener-Policy: same-origin` disconnected the
cross-origin JoyID popup from Seedsong. Fast mode now serves its document with
`same-origin-allow-popups`. The separate P2P document retains `same-origin` for
SharedArrayBuffer. The build publishes both documents and Cloudflare header rules.

JoyID is offered in Fast mode with its CKB signer selected directly. P2P mode
requires an extension wallet and explains how to switch to Fast for JoyID.

Browser MCP verified the real `testnet.joyid.dev` login popup opened, displayed
“Sign in Seedsong”, and retained `window.opener` with `opener.closed === false`.
No user Passkey was created or used, and no wallet transaction was signed or sent.
The committee should still verify its own JoyID login and signature.

References: [COOP](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Cross-Origin-Opener-Policy),
[Cloudflare header rules](https://developers.cloudflare.com/pages/configuration/headers/).

## Browser observations

Browser MCP, localhost, proxy `http://192.168.15.1:2345` for external
traffic; observations are samples, not latency guarantees.

| Check | Observation |
| --- | --- |
| Fast testnet genesis query | 2.290 s, expected genesis hash |
| First read-only mint query audit | 2.610 s through Cluster, wallet funding and public authorization checks; stopped at the read-only signer's unsupported prepare method |
| Complete unsigned preparation audit | 2.365 s to a fee-balanced plan, 265 CKB record capacity, 1,250 shannons estimated fee |
| Chain ZIP load and integrity checks | 8.017 s to active on-chain ZIP |
| Production preview `/` | COOP `same-origin-allow-popups`, `crossOriginIsolated === false` |
| Production preview `/p2p/` | COOP `same-origin`, `crossOriginIsolated === true` |
| Create at 390 px viewport | Document width 390 px, no horizontal overflow |
| Production navigation / mint entry | No page errors observed |

The complete preparation audit used the public funded address already supplied
for earlier diagnostics and a read-only signer. Only its unsigned preparation
method was supplied with standard secp256k1 dependency and dummy witness setup;
there was no signing implementation. It therefore measures RPC preparation,
not real JoyID interaction, network broadcast or block inclusion. Real wallet
fees depend on their lock scripts and witnesses.

## Reproducible committee path

1. Open the root URL in a fresh browser tab. Settings → Connection should show
   **Fast · Public RPC**. Keep the default node, or apply a compatible endpoint.
2. In Create, randomize DNA and optionally generate music. Select **Mint this DNA**.
3. Connect JoyID Passkey on testnet. Complete login in the popup. Use a wallet
   funded with enough testnet CKB for the displayed record capacity and fee. A JoyID lock with 22 bytes of arguments occupies 267 CKB per record.
4. Select **Prepare 1 record**. Record time until the review appears. Fast mode
   should not show light-client history synchronization.
5. Check the recipient, record capacity and fee. Approve signing in JoyID.
6. Check the saved receipt. `submitted` means the selected node accepted the
   transaction; only `committed` means chain inclusion. Refresh status and then
   Collection to view and play the record. If submission is uncertain, use the
   saved receipt recovery controls rather than creating a duplicate mint.
7. Separately test P2P with an extension wallet. Its initial history wait is
   expected and must not be reported as Fast-mode preparation latency.

## UI changes

Primary navigation: **Create → Collection → Listening room**. Ensemble and
Lineage live under Collection. Minting starts from the chosen DNA in Create.
Settings and Guide are header actions. Mint technical details and guide topics
are expandable; repeated DNA instructions and decorative labels were removed.
The creation grid now shrinks correctly on phones.

Screenshots: [desktop](create-desktop.png), [mobile](create-mobile.png).

## Checks

- `npm test`: 69 tests passed, including RPC acceptance/status recovery regressions.
- `npm run build`: passed; both HTML entry points emitted.
- `npm run lint`: no errors; two existing effect warnings remain.
- Browser MCP: real JoyID popup, chain ZIP, navigation, mobile width and production
  header checks above. Full wallet login/signing remains a manual acceptance step.
- Prettier passes for changed source files. Repository-wide formatting still flags
  two existing JSON fixtures (`ccc-transaction.json` and `public-mint.json`).

## Follow-up automated wallet attempt

With authorization to create a test wallet and claim faucet funds, Browser MCP
attempted real JoyID testnet registration using a Chrome virtual WebAuthn
platform authenticator. No existing user keys or recovery phrases were used.

- The WebAuthn platform-availability check returned true.
- JoyID called `navigator.credentials.create`; it succeeded with a platform
  credential and ES256 (`-7`) public-key algorithm.
- JoyID then rejected the virtual provider and displayed **“JoyID is not
  supported in current environment”**, identifying Linux / Chrome 159 and
  recommending Chrome with Google account synchronization. Its registration
  code also applies a supported-provider AAGUID check after credential creation.
- No JoyID account/address was obtained. There was **no wallet signature or
  testnet transaction broadcast**. This limitation must not be described as a
  successful end-to-end JoyID mint test.
- The official faucet UI loaded and reported approximately 1.16 billion testnet
  CKB available. No claim was submitted because registration had not produced
  an address. Funding has therefore not yet been tested.
- Seedsong's real JoyID popup still retained its opener, as in the earlier audit.
  A supported real-device login/authorization is needed to finish wallet testing.

Independent production-preview Browser MCP checks passed: invalid DNA blocks
rendering; the real music Worker produced a 5,649,400-byte RIFF/WAVE file with
32.025828 s audio; playback advanced; SVG downloaded; Listening Room generated
music, exported Markdown and restored the selected track, score and comment
after reload. No page errors were observed. Synthetic ratings were confined to
an isolated test context and labelled **AUTOMATED QA ONLY**; they are not user
listening feedback.

The Listening Room browser regression now targets the selected track's h2
instead of all repeated card titles, and clicks the visible rating label rather
than forcing a click on MUI's hidden radio input.

## LAN access follow-up

The reported `http://192.168.15.188:4000/` failure had a separate server access
problem: the running Vite command (`vite --port=4000`) listened only on
`127.0.0.1:4000`. Local HTTP returned 200 while direct LAN HTTP was refused.
The screenshot's 503 may have been produced by an intermediary; no proxy error
log was available to establish its exact source.

Vite now explicitly listens on `0.0.0.0`. After its configuration reload,
Browser MCP opened the exact LAN URL with the proxy bypassed: HTTP 200, collection
UI visible, real JoyID testnet popup opened, opener present/not closed, no
window-closed message and no page exceptions. No login or signing was performed
in this check. This does not prove that an intermittent client proxy failure is
resolved; bypass the LAN address in that proxy if it still returns 503.

Chrome also reports that plain LAN HTTP is an untrustworthy origin and ignores
COOP there. The wallet UI now explains this environment limitation. Use HTTPS
or an SSH tunnel to localhost for full wallet/P2P testing; README includes the
command. On a separate controlled test, an empty HTTP 503 main document alone
did not reproduce JoyID's window-closed message, so the message is not attributed
solely to the 503 or the missing secure context.
