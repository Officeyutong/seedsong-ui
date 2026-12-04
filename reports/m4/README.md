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

The testnet transaction hashes, wallet recording and browser network evidence
must come from an actual acceptance session. They are currently pending.
