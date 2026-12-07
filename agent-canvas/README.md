# Agent Canvas

A desktop app that runs Claude Code, Codex, Gemini, plain shells, VS Code and web pages side by side on one canvas. Each agent pane is a real terminal in your project folder, using your own logins and your own command-line tools.

![Agent Canvas with Claude, Shell and Codex panes](screenshot.png)

## Run it

You need [Node.js](https://nodejs.org) 18 or newer, plus the agent tools you want to use (`claude`, `codex`, `gemini`), already installed and signed in. For the VS Code pane you need [VS Code](https://code.visualstudio.com) with its `code` command working in a terminal.

```bash
cd agent-canvas
npm install
npm start
```

On Linux, `npm install` builds one native part (the terminal driver), so you need `python3`, `make` and a C++ compiler (`sudo apt install build-essential python3`). macOS and Windows use ready-made builds.

## Use it

- **Folder button** (top left): the project folder new panes open in.
- **+ Claude / + Codex / + Gemini / + Shell**: open a pane running that tool.
- **Move** a pane by dragging its title bar. **Resize** it from the bottom-right corner. **Pan** the canvas by dragging the background or scrolling over it.
- **Tile** fits every pane into the window.
- **Send to all**: type a prompt in the toolbar box and press Enter. It goes to every pane with **to all** ticked, which makes it easy to give Claude and Codex the same task and compare.
- **Rename** a pane by double-clicking its title.
- **↻** starts a fresh session in that pane. **✕** closes it and stops its process.
- A blue dot on a pane means it printed something while you were looking elsewhere.
- **Ctrl + / Ctrl − / Ctrl 0** (Cmd on Mac) change the terminal text size.
- On Windows and Linux, copy with **Ctrl+Shift+C** and paste with **Ctrl+Shift+V**.

When an agent quits, the pane drops back to a normal shell prompt in the same folder.

## VS Code and Browser panes

**+ VS Code** opens VS Code on the project folder, inside the canvas. It works by running VS Code's own local web server (`code serve-web`) on your computer.

- The first time, the app asks you to accept Microsoft's license terms for that server. It remembers your answer.
- The first start can take a minute while VS Code sets up the server. After that it's quick.
- All VS Code panes share one server, which stops when you quit the app.
- The server only listens on your own computer and needs a secret token, so other programs and websites can't use it.
- If the `code` command isn't found: on a Mac, open VS Code, press Cmd+Shift+P and run "Shell Command: Install 'code' command in PATH". On Windows and Linux, the installer normally sets it up. To use a different install, start the app with `AGENT_CANVAS_CODE=/path/to/code npm start`.
- VS Code's web version runs most extensions, but not all of them.

**+ Browser** opens a web page, such as your dev server. Type an address like `localhost:3000` and press Enter. If nothing is running there yet, start your dev server and click **Try again**.

Pages in these panes run sandboxed: they can't reach the app or your files, and links that open new windows go to your normal browser. ↻ reloads the page.

## Your layout is saved

Panes, positions, sizes and the project folder are saved as you go. Next time you open the app:

- **VS Code** panes reopen on their folder, and **Browser** panes on the page they last showed.
- **Claude** panes reopen their own conversation. Each Claude pane gets its own session ID. If that pane never started a conversation, it starts a new one.
- **Codex** panes run `codex resume --last`, which opens your most recent Codex conversation. Two Codex panes will both open that same one.
- **Gemini** and **Shell** panes start fresh.

## Add or change agents

Click **Agents…** to open `agents.json`. Each entry is a toolbar button:

```json
{
  "id": "aider",
  "name": "Aider",
  "color": "#c678dd",
  "command": "aider",
  "resumeCommand": "aider --restore-chat-history"
}
```

- `command` is typed into a new pane's shell. Leave it empty for a plain shell.
- `resumeCommand` (optional) is used instead when the app reopens a saved pane.
- `{sessionId}` is replaced with that pane's own ID.
- `a || b` means "run b if a fails". The app rewrites it for Windows PowerShell 5.

Save the file and click back into the app: the toolbar updates. To get the default list back, delete `agents.json` and restart.

The settings live in your user data folder:

- macOS: `~/Library/Application Support/agent-canvas/`
- Windows: `%APPDATA%\agent-canvas\`
- Linux: `~/.config/agent-canvas/`

They are `layout.json`, `agents.json` and `settings.json` (your answer to the VS Code license question).

## How it works

- `main.js` opens the window and starts each pane's shell with `node-pty`. It types the agent command once the shell prompt is up, and saves the layout.
- `vscode-server.js` finds the `code` command, starts and stops VS Code's local web server.
- `preload.js` is the only bridge between the page and your machine.
- `renderer/` holds the canvas UI. The terminals use `xterm.js`.

Press **F12** to open developer tools if you want to change the app itself.
