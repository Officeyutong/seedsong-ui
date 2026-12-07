# M4 testnet acceptance

Build and serve the site using the setup and hosting steps in the root README.
Connect a funded testnet wallet holding three expendable records. Select the
deployed decoder ZIP in Settings. Keep DevTools Network open for P2P evidence.

1. In Gallery select a record and review **Melt**. Save the parent OutPoint,
   reviewed fee and destination. Only sign if you intend to destroy that record.
   Check the receipt until committed, then compare the returned output with the
   preview and refresh the wallet collection.
2. Use **Add to remix cart** on two different gallery cards. You can switch pages between selections. Choose **Review remix** in the cart.
   Review the Remix, save both parent IDs, the child DNA, fee and change. After
   signing, save the confirmed transaction hash and child output index.
3. Paste the child OutPoint in **Lineage**. Confirm the two displayed parent
   IDs and creation hash. Try a regular mint from the same Cluster as a negative
   control. A disconnected or unsynchronized light client can lack a proof.
4. In **Ensemble**, select a conductor and a record with a different role.
   Generate, play and export the options and WAV. Repeat with the same
   selections. Missing roles play the conductor's DNA.
5. Capture a short wallet walkthrough showing the previews, confirmed receipts,
   lineage results and ensemble playback. Keep wallet secrets off screen.

The maintainer accepted all four gameplay features. The supplied screenshots show:
- Melt committed at 0x3bfc804e5e37c16bc4a9e9847329a16576a268a9bd2a359448da7174e9dd66da.
- Remix committed at 0xc1877a47d591b2d54e785516b0d4fff1b38df02da9a625f53675e34b1eb6b73f.
- Positive Lineage for that Remix output 1.

Exact signed receipts, a manual negative OutPoint and a browser Network capture
are still pending archival. The automated lineage regression includes an
ordinary-mint negative control. Independent RPC rechecks returned HTTP 403.
Full evidence and test logs are also recorded in seedsong-base/reports/m4.

[100-track browser listening collection and feedback instructions](listening-collection.md)
