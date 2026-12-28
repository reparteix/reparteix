# ADR-004: One-use sync invitations and preview-only TURN

## Decision

A host creates a new invitation for one peer. A random signaling room ID and a
separate 256-bit invitation secret are generated locally. The invitation expires
after ten minutes; the host enforces expiration and consumes it on the first
successful authentication. After that, no other connection can claim it. If
that connection fails, the host must generate a new invitation.

The invitation is a bearer credential: share it only with the intended receiver.
It lives in the URL fragment for sharing and in memory during the session. The
receiver removes it from the address before connecting; it is not sent to
signaling or saved to storage. Previous reusable-password links are not accepted
by this flow. Update both devices and create a fresh invitation.

The peers prove possession of the invitation using Web Crypto HKDF/HMAC,
including both nonces, DTLS fingerprints, room ID, group ID, transport, expiry,
and role in the authenticated transcript. No group identifiers or sync
envelopes are sent over the data channel before the other peer authenticates.
The snapshot stays AES-GCM encrypted at the application layer, in addition to
WebRTC's DTLS. The merge and snapshot format are unchanged.

## TURN experiment

- Normal builds use direct WebRTC with their explicit STUN configuration.
- PR previews enable an explicit **Prova per relé TURN** option. It forces relay
  ICE and uses PeerJS's bundled shared TURN configuration. It is not a
  production fallback. A normal build refuses a relay-test invitation.
- Use only a disposable group with fictitious data. First confirm direct sync
  works; then create a fresh relay-test invite, open it in a second browser and
  verify the selected ICE candidate pair includes a `relay` candidate. Do not
  copy raw WebRTC diagnostics containing IP addresses into an issue.
- A relay can see network metadata despite content encryption. Do not enable a
  production relay until its availability, terms and operational limits have
  been verified. In particular, configured TURN endpoints alone do not prove
  that an actual relay allocation works.
