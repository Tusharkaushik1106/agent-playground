# Playground

A Windows desktop app for running Claude Code and Codex agents side by side. Every agent is a small character on a canvas: you can see who is working, who needs you and who has finished, open any of them as a chat, and pass what one knows to another.

It runs the `claude` and `codex` programs already on your computer, signed in as you, so agents count toward your own plan. This is an independent project. It isn't made, endorsed or supported by Anthropic or OpenAI.

## Install

You need Windows, [Node.js](https://nodejs.org) 22 or newer to build it, and at least one of Claude Code or Codex installed and signed in.

```powershell
npm install
npm run build
```

Then run `dist\Playground Setup 1.0.0.exe`. It adds Playground to your Start menu and desktop. The installer isn't signed, so Windows may ask before running it. To try the app without installing, use `npm start`.

When you close the window it stays in the tray while agents are busy, then shuts down by itself.

## On the canvas

| To | Do this |
|---|---|
| Add an agent | Press the plus (or `N`), choose Claude or Codex, choose a folder |
| Add one in a particular spot | Right-click the canvas there |
| Create a main agent | Right-click the canvas, choose **New main agent**, type its name |
| Talk to a main agent | Type in the bar at the bottom (or press `/`). With several, the small character in the bar switches between them |
| Move an agent to another team | Right-click it, **Change team** |
| Give one agent everything another knows | Point at it, then drag the loose end of yarn that appears to another agent, or to an empty spot for a new one |
| Line everyone up | Press the sort button at the bottom right (or `S`, or type `sort` in the bar). Undo puts them back |
| Change an outfit, stop, free up context, remove | Right-click the agent |
| Move around | Drag the canvas, scroll to zoom, double-click to see everyone |

Agents name themselves after the first thing you ask. Click the name in a conversation to change it.

**Light** under a character is its status: white is working or newly finished, amber needs you, red hit an error, none is resting.

**The strip** at its feet is its context. It fills as the conversation grows, turns amber at 70% and red at 90%. Full means 700k tokens, the same point your Claude settings summarize at. Models with a smaller window, such as Codex's 475k, are measured against their own.

## Threads

A thread passes one agent's whole conversation to another.

- **To an empty spot:** a new agent of the same kind starts with an exact copy, instantly and without using your plan.
- **To an agent already on the canvas:** it is handed the conversation to read. If you have told it what to do once the thread arrives, it does it straight away. This uses your plan like any other message, and a long conversation takes up room in its context. Codex and Claude can pass to each other this way.
- **From an agent that is still working:** the thread waits, and passes everything on when it finishes.

A thread passes things once. Click it to pass along what's new, or to cut it.

## Notifications

When you are in another app, Windows notifies you when an agent asks something, needs approval, finishes or hits an error, and once for each new version of Claude Code or Codex. Click one to go straight there. To turn them off, right-click the canvas.

## Characters

Each new Claude agent gets an outfit at random, and what the characters do is random too, chosen to suit what the agent is up to. Stroke one with the pointer and see.

To use a character of your own, put a `character.js` in the `.agent-playground` folder in your user folder, with the same three exports as [public/character.js](public/character.js). An `icon.svg`, `icon.ico` and `notify.png` there replace the app's pictures.

## Main agents

A main agent can see and direct everyone, and looks after its own team. It is told when its team finishes and reports back, which uses a little of your Claude plan each time. Right-click it to pause updates. It also pauses itself after 15 updates in a row without a word from you. It can't approve anything for you.

## In a conversation

- **Message box:** the plus attaches any files (or drag them in, or paste). Images are shown to the agent directly; other files are handed over by location. Type `/` for commands.
- **Commands:** type `/` and they work as they do in the command line: arrows to move, Tab to complete, Enter to run, Esc to close. `/model`, `/effort`, `/usage`, `/context`, `/mcp`, `/permissions`, `/resume`, `/agents`, `/skills`, `/outfit` and `/help` open their own screen where you type. `/resume` brings an earlier conversation back as a new agent beside this one.
- **Session panel:** how this agent is set up, at a glance. Click a line to change it. **Continue in a terminal** hands the conversation to the real command line for the few things that only work there.
- **Preview:** pages, images, PDFs, videos and documents the agent makes, a local site such as `localhost:3000`, or a web page. Links in the chat open here; hold Ctrl for your browser. Sites that forbid embedding, claude.ai included, offer to open in your browser instead.
- Press the down arrow, `Esc`, or click outside to go back to the canvas.

If a new Claude model isn't in the menu, choose **Another model** and type its name, or update Claude Code.

## Privacy

Conversations, layout and dropped-in files are kept in `.agent-playground` in your user folder, not in this one. The page only answers to this computer, and other websites can't connect to it.

## API keys

If you are signed in to a Claude plan, API keys in your environment are left out, so agents don't switch to pay-per-use billing without you noticing. If you aren't, your key is used. To use it anyway, set `PLAYGROUND_USE_API_KEY=1`.

## For developers

`npm run serve` runs it in a browser at `localhost:4317`, without the desktop parts. `npm test` runs the tests. There is no build step for the page.

| Folder | What is in it |
|---|---|
| `desktop/` | The window, tray icon and notifications (Electron) |
| `server/` | Talks to the agents: `claude.mjs` (Claude Agent SDK), `codex.mjs` (Codex app server), `main-agent.mjs`, `threads.mjs`, `preview.mjs` (serves agents' files from a separate port) and `store.mjs` |
| `public/` | The page, in plain JavaScript |

The server only listens on this computer, and refuses any page but its own. The colours follow the Phenomenon theme from the Warp terminal and are at the top of `public/style.css`.
