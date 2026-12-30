# Answer exact lookups locally

If you need fields already present in one small public JSON file, APE can copy them without sending a request to a model. The [interactive demo](https://dattadhebe.github.io/ape/fields/) runs in your browser. Ordinary APE setup leaves direct answers off.

## Start a session

Use Node.js 22 or 24 and Git in a trusted repository root. Review the entire file and your project’s rules. Approve only public data you can disclose directly. The local reader does not ask the agent to apply additional instructions. If those instructions require review, redaction, citations, calculations or any other work, keep using your agent directly.

Preview first. APE checks the files locally. It prints the selected paths and fallback program without showing file contents or launching that program.

```sh
npx --ignore-scripts DattaDhebe/ape fields --file package.json
```

Add `--yes` to start. To keep all requests local, leave out the agent command.

```sh
npx --ignore-scripts DattaDhebe/ape fields --file package.json --yes
```

> From package.json, give me name and version as JSON.

In a terminal, enter one independent request per line. Type `/exit` to end the session and forget the approvals. To use another file, repeat `--file` before `--yes`. With an approved array of routes, a request could be “From routes.json, return name, km and closed for code R8 as JSON.” APE needs one exact match.

## Repeat a lookup in any language

Use this optional terminal mode for the same question about different records. The [interactive preview](https://dattadhebe.github.io/ape/fields/#repeat-lookup) shows what happens when the wording changes. The [benchmark](../eval/agent/known-query/README.md) measures a mix of 50% exact repeats and 50% changed requests across four projects.

In the [follow-up comparison](../eval/agent/refresh/README.md), the test harness supplies the full current data to both agents. This terminal mode forwards just your original line on a miss. [Compare unchanged and edited files](https://dattadhebe.github.io/ape/fields/#mixed-tasks).

1. Choose one public JSON table in a trusted Git project. For this example, save the two records below in `fleet.json`.

   ```json
   [
     {"id":"V7","seats":6,"city":"Kōbe"},
     {"id":"V8","seats":0,"city":"Lyon"}
   ]
   ```

2. Start once per session. Without `--yes` the command previews the file selection. The first command keeps all requests local. Choose one of the others for agent fallback.

   ```sh
   npx --ignore-scripts DattaDhebe/ape fields --repeat --file fleet.json --yes
   npx --ignore-scripts DattaDhebe/ape fields --repeat --file fleet.json --yes -- codex exec -
   npx --ignore-scripts DattaDhebe/ape fields --repeat --file fleet.json --yes -- claude -p
   ```

3. Enter an ordinary question such as “Busca V7 en fleet.json y dame seats y city como JSON.” APE finds the ID and literal field names in that example. Review the proposed rule. In this case it should match `id` and return exactly `seats` and `city`. Type `approve` only if those fields, in that order, fully satisfy the request for any matching ID. Any other response cancels. The example stays local.
4. The first answer is `{"seats":6,"city":"Kōbe"}`. Enter “Busca V8 en fleet.json y dame seats y city como JSON.” The next answer is `{"seats":0,"city":"Lyon"}`. APE looks up the new record each time.
5. Type `/exit` to discard the rule. Restart to approve a new one.

Only the ID may change. The example is the exact wording you expect to reuse. You can write it in your own language. The file must contain at least two flat records with the same ASCII keys, simple scalar values and one unambiguous string ID per row. Supported IDs have a fixed prefix of 1–12 uppercase Latin letters, an optional hyphen and 1–12 digits. The example must mention the file and output fields literally. Use the ID to select a row, and request other fields as output. Arrays of objects with missing fields, repeated IDs, nested values or unsafe numbers defer.

This mode relies on your approval of the exact projection. It does not interpret arbitrary instructions, filters or exceptions. Decline if your project requires extra work, if a field is missing from the preview or if the ID itself must appear in the answer. The terminal stores the binding in memory, disables line history and checks the approved file version before each local answer. A new instruction, changed punctuation, unknown ID or file change falls back to the program you selected. The program has its normal permissions and can send data or incur charges. With no program, APE reports a miss instead. Use an interactive terminal. Piped input cannot provide owner approval.

A request with different wording skips the lookup without reading the table. Before a matching lookup, APE checks direct project guides in the project root and each directory down to the table. A detected change to `AGENTS.md`, `AGENTS.override.md`, `CLAUDE.md`, `CLAUDE.local.md` or `.claude/CLAUDE.md` cancels the approval for this session. Exit and approve again after changes. This check cannot track imports, `.claude/rules`, custom or global instructions, or transient changes between checks. Use a trusted project with no concurrent writers. If any other rules could affect the answer, keep repeat mode off.

## Send other work to your agent

Choose **one** command. An unmatched request starts a fresh process and goes to its standard input. The program inherits your working directory, terminal output, environment and permissions. Use a trusted executable and trusted arguments. Your agent may read other files, send data, edit the project or incur charges. The selected file list applies only to the local reader.

```sh
npx --ignore-scripts DattaDhebe/ape fields --file package.json --yes -- codex exec -
npx --ignore-scripts DattaDhebe/ape fields --file package.json --yes -- claude -p
```

For another client, use a foreground program that accepts one request on standard input and terminates. APE passes literal arguments without a shell. Use a native executable outside the project or a Node entry point on Unix. Windows requires a native `.exe`. Shells and `.cmd` launchers are unsupported. Keep your normal project instructions and agent permissions. Each fallback is independent. A follow-up that depends on conversation history belongs in your usual agent session.

Piped input is one UTF-8 request, including any newlines. APE forwards the original bytes once on a miss. A local answer goes to standard output as one JSON object followed by a newline, with status on standard error. Piped local success exits 0. A local miss without a fallback exits 1. Invalid setup or input exits 2. APE passes through the fallback exit code. It never automatically retries. Cancellation targets the immediate child only.

## What qualifies

- The request must identify the source and explicitly ask for JSON with specific keys. The matcher recognizes a limited set of English phrasings. Unclear requests, calculations, edits and unsupported output requirements go to the fallback.
- The file must contain one object or an array of records with an unambiguous equality match. Output is limited to 12 top-level scalar fields. The parser rejects duplicate members and numeric tokens other than safe integers. It preserves strings, booleans and nulls. It never evaluates data as instructions.
- Use one to eight reviewed JSON files up to 64 KiB each. Give plain lowercase project-relative paths with forward slashes, up to three directories deep. Use a normal Git root with a `.git` directory. Linked, ignored and some sensitive-looking files are ineligible. APE’s content checks can miss private material. Review files yourself.
- APE stores file fingerprints only in memory and checks them again before returning a local answer. If a file changes, restart and review it before approving again. Avoid concurrent writers. When approval fails at startup, the launcher stops before invoking any agent.
- The browser illustrates the request and JSON checks using editable fictional data. Only the terminal and host integrations can verify Git visibility, paths, file identity and file contents on disk.

## Use the reader in another host

A trusted host can install the [session handler](../profiles/field-lookup.mjs) before it makes its normal model request. Keep file approvals in host configuration and honor any existing access checks for each request. The prompt cannot add files.

```js
import { fieldSession } from './profiles/field-lookup.mjs'

const lookup = await fieldSession(process.cwd(), ['package.json'])
if (!lookup) throw new Error('Review the project and approved files.')

async function answer(request) {
  const result = await lookup(request)
  if (result) return result.text
  return runYourAgent(request)
}
```

This example assumes your existing `runYourAgent` function handles an ordinary request. To undo the integration, remove the lookup and invoke that function directly. No repository settings or background services are installed.

[Inspect the comparison and the cases that needed an agent](../eval/agent/fields/README.md).
