<div align="center">

<img src="docs/banner.webp" alt="Playground: your Claude Code and Codex agents, side by side on one canvas" width="100%">

<br><br>

![Windows](https://img.shields.io/badge/Windows-10%20%7C%2011-2E5D9E?style=for-the-badge)
![Electron](https://img.shields.io/badge/Electron-45-2B2D2C?style=for-the-badge&logo=electron&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js-22%2B-2B2D2C?style=for-the-badge&logo=nodedotjs&logoColor=white)
![Page](https://img.shields.io/badge/page-plain%20JavaScript-2B2D2C?style=for-the-badge&logo=javascript&logoColor=white)

![Works with Claude Code](https://img.shields.io/badge/works%20with-Claude%20Code-E0AD62?style=flat-square)
![Works with Codex](https://img.shields.io/badge/works%20with-Codex-E0AD62?style=flat-square)
![Release](https://img.shields.io/github/v/release/Tusharkaushik1106/agent-playground?style=flat-square&color=799C92)
![Last commit](https://img.shields.io/github/last-commit/Tusharkaushik1106/agent-playground?style=flat-square&color=799C92)
![Stars](https://img.shields.io/github/stars/Tusharkaushik1106/agent-playground?style=flat-square&color=799C92)

**A desktop app where every coding agent is a small character you can see, talk to and direct.**

[Download](https://github.com/Tusharkaushik1106/agent-playground/releases/latest) · [Install](#install) · [What you can do](#what-you-can-do) · [Shortcuts](#shortcuts) · [How it works](#how-it-works) · [Privacy](#privacy-and-billing)

</div>

<br>

<img src="docs/canvas.webp" alt="The canvas: a main agent below its team. One agent holds up a question, one is painting, and three helpers stand above their parent." width="100%">

At a glance you know who is working, who has finished and who needs you. Open any agent and it becomes a full conversation. Close it and it drops back onto the canvas and carries on.

It runs the `claude` and `codex` programs you already have, signed in as you.

<br>

## What you can do

### Pass everything one agent knows to another

<img src="docs/thread.gif" alt="Pulling a thread of yarn from one agent to another" width="100%">

Pull a thread out of an agent and drop it on another.

| Drop it on | What happens |
|---|---|
| **An empty spot** | A new agent starts with an exact copy of the whole conversation. No message is sent, so it uses none of your plan |
| **An agent you have briefed** | It reads the conversation, then does what you told it to |
| **Anyone, while the first is still working** | The thread waits, and passes everything on when it finishes |

Claude and Codex can pass context to each other.

### Talk to your agents

<img src="docs/conversation.webp" alt="A conversation, with your other agents listed on the left" width="100%">

Your other agents are listed on the left, grouped by project, so you can go from one conversation to the next. Replies flow in smoothly, and stay where you are when you scroll back to read.

Steps fold into one line, with diffs and output a click away. Code is shown in colour with a copy button. Approvals, questions and plans appear in the conversation. Attach files, or preview the pages, images and documents an agent makes beside the chat.

### Use commands as you do in the command line

<img src="docs/commands.webp" alt="The /model screen, driven by the arrow keys" width="78%">

Type `/` and use the arrows, <kbd>Tab</kbd> and <kbd>Enter</kbd>.

`/model` `/effort` `/usage` `/context` `/permissions` `/mcp` `/resume` `/agents` `/skills` `/outfit` `/help`, plus every command and skill Claude Code offers in that folder.

New Claude chats start on Opus 5.6 with high effort, in Auto: Claude decides what is safe to do without asking. Change any of them under the message box, and that chat keeps your choice.

### Give one agent a team

A **main agent** can see and direct everyone. It starts agents, gives them work, passes context between them and tells you what came back. Have as many as you like, each with its own team.

### Be told when it matters

Windows notifies you when an agent asks something, needs approval, finishes or fails, and when a new version of Claude Code or Codex is out. Only while you are looking elsewhere, and one click takes you there.

### Dress them up

<img src="docs/wardrobe.webp" alt="The wardrobe, showing a pirate, a ninja, a knight and others" width="62%">

More than 50 outfits, given out at random so agents are easy to tell apart. They read, type, forge and paint while they work, and fish, juggle or strum when they have nothing to do.

<img src="docs/snow.webp" alt="Characters in the snow: building a snowman, throwing snowballs, shovelling, sledding, skating and asleep in an igloo" width="100%">

On snow days they build snowmen, throw snowballs, sled, skate, shovel and sleep in igloos.

<br>

## Install

**You need** Windows, and [Claude Code](https://code.claude.com/docs) or [Codex](https://github.com/openai/codex) installed and signed in.

1. Download **[Playground-Setup.exe](https://github.com/Tusharkaushik1106/agent-playground/releases/latest)** from the latest release.
2. Run it. Playground opens, and appears in your Start menu and on your desktop.

> [!NOTE]
> The installer isn't signed, so Windows may say it protected your PC. If you trust it, choose **More info**, then **Run anyway**. Each release lists a SHA-256 checksum to compare your download with.

<details>
<summary><b>Build it yourself</b></summary>
<br>

This also needs [Node.js](https://nodejs.org) 22 or newer.

```powershell
git clone https://github.com/Tusharkaushik1106/agent-playground.git
cd agent-playground
npm install
npm run build
```

The installer is then in `dist`. To run the app without installing it, use `npm start`.

</details>

Closing the window leaves busy agents working in the tray. With nothing to do, it shuts down by itself after a minute.

<br>

## Shortcuts

| Key | On the canvas |
|---|---|
| <kbd>N</kbd> | Add an agent |
| <kbd>/</kbd> | Message the main agent |
| <kbd>S</kbd> | Sort everyone into a line, with an undo |
| <kbd>T</kbd> | Pull a thread from the selected agent |
| <kbd>Esc</kbd> | Close whatever is open, or go back to the canvas |
| <kbd>Ctrl</kbd> <kbd>B</kbd> | In a conversation, hide or show the list of agents |
| Right-click | Add an agent there, or change the one you clicked |
| Scroll, drag, double-click | Zoom, move around, see everyone |

**The light** under a character is its status: white is working or newly finished, amber needs you, red hit an error. **The strip** at its feet is its context, which turns amber at 70% and red at 90%. Full is 700k tokens, or the model's own window if that is smaller.

<br>

## How it works

```mermaid
flowchart LR
  subgraph app [Playground]
    W[Window<br>canvas and conversations] <--> S[Local server]
    S --> N[Notifications and tray]
    P[Previews<br>on a separate port] --> W
  end
  S <--> C[Claude Code<br>one per awake agent]
  S <--> X[Codex<br>one for all agents]
  C & X <--> F[(Your folders)]
```

| Folder | What is in it |
|---|---|
| [`desktop/`](desktop) | The window, tray icon and notifications |
| [`server/`](server) | Runs the agents, main agents and threads, and keeps the canvas |
| [`public/`](public) | The page, with no framework and no build step |
| [`test/`](test) | Tests, run with `npm test` |

`npm run serve` runs it in a browser at `localhost:4317`, without the desktop parts. An idle Claude agent takes about 190 MB of memory, and its program is closed after 10 minutes with nothing to do. It picks up where it left off when you message it.

<details>
<summary><b>Use a character of your own</b></summary>
<br>

Put a `character.js` in the `.agent-playground` folder in your user folder, with the same three exports as [`public/character.js`](public/character.js). The outfits and animations work with it as they are. An `icon.svg`, `icon.ico` and `notify.png` there replace the app's pictures.

</details>

<br>

## Privacy and billing

- **Conversations stay with you.** They are kept in `.agent-playground` in your user folder. What you send to an agent goes to Anthropic or OpenAI, as it does in their own programs.
- **Only this computer can connect.** The server refuses other machines and other websites.
- **What agents make is kept apart.** Previews come from a separate port and can't leave the agent's folder or show hidden files.
- **You stay on your plan.** If you are signed in to a Claude plan, API keys in your environment are left out, so agents can't switch to pay-per-use billing without you noticing. Without a plan your key is used. To use it anyway, set `PLAYGROUND_USE_API_KEY=1`.

<br>

<div align="center">
<sub>An independent project, not made, endorsed or supported by Anthropic or OpenAI.<br>Claude and Claude Code are trademarks of Anthropic. Codex is a trademark of OpenAI.</sub>
</div>
