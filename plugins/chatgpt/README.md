# Reparteix for the ChatGPT directory

This submission is a skills-only plugin. It does not declare an MCP server, require desktop execution, run a Reparteix backend, or request access to any existing group.

## Build and test

From the repository root, run `npm ci` and `npm run build:chatgpt` (Python 3 is used only to create the ZIP). The result is `dist-chatgpt/reparteix-chatgpt.zip`. It includes a generated copy of the canonical skill and a bundled Node script that uses the app's domain schemas and balance calculations. The script runs without npm installs or network access.

In a test ChatGPT environment with the skill loaded, try:

> Anna paid €90 for a meal on 28 December 2026. Split it equally between Anna, Pau and Gina. Prepare it for Reparteix.

The answer should show two €30 transfers, offer a valid `.reparteix.json` download, and only put the data into an **Obre a Reparteix** URL with the user's agreement. Open the link in a clean browser and check that the imported group has the same expense and balances. If an environment cannot run the bundled script, the skill falls back to directing the user to the website and must not invent an import URL.

## Submit to the directory

In [OpenAI Platform → Plugins](https://platform.openai.com/plugins), use a verified publisher identity with permission to submit. Upload the ZIP as a skills-only plugin, complete the listing (including the public privacy policy URL), review the scan and test the user flow before submitting. See the [submission guide](https://developers.openai.com/plugins/deploy/submission) and [plugin guidelines](https://developers.openai.com/plugins/plugin-guidelines). No developer identity, credentials or sensitive group data belong in the ZIP.

**Listing summary:** Split shared expenses and see who owes whom. Open a prepared split in Reparteix to review and save it in your browser, without a Reparteix account. Reparteix does not connect to your existing groups from ChatGPT.

**Privacy:** The skill operates on what the user supplies to ChatGPT. The handoff script runs without network access and sends nothing to a Reparteix backend. An optional handoff link includes the group data in the URL fragment; it is not encrypted and should not be shared publicly. The file option does not put those details in a URL.
