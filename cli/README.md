# Reparteix CLI

A local, scriptable client for the same expense engine and WebRTC protocol as the webapp. Requires Node.js 22+. It uses native WebRTC via libdatachannel: no browser or background service is installed.

Build and install from the repository root:

```sh
npm ci
npm run build:cli
npm pack ./cli
npm install --global ./reparteix-cli-0.2.0.tgz
reparteix --help
```

The data directory is ${XDG_DATA_HOME:-$HOME/.local/share}/reparteix-cli by default. Override with `REPARTEIX_DATA_DIR` or `--data-dir`. Each directory is a separate device; run one command at a time per directory. The store is a private `state.json` file. If you tried the Chromium-based 0.1 preview, export your groups with that version and import them with this one; it does not read the former Chromium profile.

## Join a group that already exists in the webapp

1. Open that group on a device that already has it. Start **Sincronitzar** and copy the share link. Leave the webapp waiting.
2. Feed the link to `reparteix sync join --stdin`. For example, in Bash:
   ```sh
   read -rs -p 'Sync invitation: ' INVITE; printf '\n' >&2
   printf '%s\n' "$INVITE" | reparteix sync join --stdin
   unset INVITE
   ```
3. Run `reparteix group list` to see the shared group. This adds a device, not a participant.

Start the next exchange with `reparteix sync run GROUP_ID` and start sync from the webapp. The passphrase from a successful exchange is stored in this CLI store; `sync forget GROUP_ID` removes the saved passphrase. Use `--stdin` to supply a new one. To share a CLI-created group, make a link with `sync link GROUP_ID --stdin`, then run `sync host GROUP_ID --stdin` with the same passphrase and open the link in the webapp. Links contain the passphrase: share them privately and never log them.

Both peers must be online at the same time. This uses the same public PeerJS signaling and STUN defaults as the app, not a Reparteix-hosted backend. For custom signaling/ICE (including TURN), pass a JSON file with `--sync-config` on each exchange and configure the other device for the same signaling server. Without TURN, some networks won't establish a direct connection. For offline handoff, use `backup export` / `backup import`.

## Script or agent use

The tarball includes a generated copy of the root [Agent Skill](../SKILL.md) at
`dist/SKILL.md`, with no agent-specific metadata or tool dependencies. Add
`SKILL.md` to your agent's skill directory under `reparteix/` using that agent's instructions. If it does not load
skills, give it the same file as instructions. The only runtime requirement for
the agent is terminal access to `reparteix` (check with `reparteix --version`).
Installing the CLI does not configure any agent.

All commands emit one JSON result to stdout. Status and errors go to stderr; a failed command exits nonzero. Use IDs from the JSON rather than matching display names.

```sh
reparteix group list
reparteix member list GROUP_ID
reparteix expense add GROUP_ID --json expense.json
reparteix balance settlements GROUP_ID
reparteix backup export GROUP_ID > group.reparteix.json
```

Example `expense.json`:

```json
{
  "description": "Pizza",
  "amount": 30,
  "date": "2026-12-28",
  "payerId": "MEMBER_A",
  "splitAmong": ["MEMBER_A", "MEMBER_B"]
}
```

A payment payload uses `fromId`, `toId`, `amount`, and `date`. Update commands accept only the fields to change. JSON can also be piped with `--json -`. Operations use the same local storage and sync semantics as the webapp; there's no remote API. Backups and the CLI store hold personal financial data.
