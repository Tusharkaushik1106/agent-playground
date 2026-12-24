// Attaching files: the normal Windows file window, plus somewhere to put files dropped onto the page.
import { execFile, spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { DATA_DIR, uid } from './store.mjs'

const IMAGES = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp' }

// A tiny always-on-top owner keeps the file window from opening behind everything else.
const DIALOG = `
[Console]::OutputEncoding = [Text.Encoding]::UTF8
Add-Type -AssemblyName System.Windows.Forms
$owner = New-Object System.Windows.Forms.Form -Property @{ TopMost = $true; ShowInTaskbar = $false; Opacity = 0; Width = 1; Height = 1; StartPosition = 'CenterScreen' }
$owner.Show(); $owner.Activate()
$d = New-Object System.Windows.Forms.OpenFileDialog -Property @{ Multiselect = $true; Title = 'Attach files'; Filter = 'All files|*.*|Images|*.png;*.jpg;*.jpeg;*.gif;*.webp|Documents|*.pdf;*.docx;*.xlsx;*.pptx;*.md;*.txt;*.csv|Videos|*.mp4;*.mov;*.webm;*.mkv' }
if ($env:PICK_FROM) { $d.InitialDirectory = $env:PICK_FROM }
if ($d.ShowDialog($owner) -eq 'OK') { $d.FileNames }
$owner.Close()`

let open = false
export function pickFiles(from) {
  if (process.platform !== 'win32') throw new Error('Drag files onto the conversation instead.')
  if (open) throw new Error('The file window is already open.')
  open = true
  return new Promise((resolve, reject) => {
    execFile('powershell.exe', ['-NoProfile', '-STA', '-EncodedCommand', Buffer.from(DIALOG, 'utf16le').toString('base64')],
      { env: { ...process.env, PICK_FROM: from || '' }, windowsHide: true, encoding: 'utf8' }, (err, out) => {
        open = false
        if (err) return reject(new Error('The file window couldn’t open. Drag files onto the conversation instead.'))
        resolve(out.split(/\r?\n/).filter(Boolean).map(describe).filter(Boolean))
      })
  })
}

export function describe(file) {
  try {
    const st = fs.statSync(file)
    return st.isFile() ? { path: path.resolve(file), name: path.basename(file), size: st.size, image: path.extname(file).toLowerCase() in IMAGES } : null
  } catch { return null }
}

/** Images small enough to send are put straight in the message, so the agent sees them. */
export function asImage(f) {
  const type = IMAGES[path.extname(f.path).toLowerCase()]
  return type && f.size <= 5e6 ? { type, data: fs.readFileSync(f.path).toString('base64') } : null
}

export function saveUpload(req, name) {
  const dir = path.join(DATA_DIR, 'uploads')
  fs.mkdirSync(dir, { recursive: true })
  const file = path.join(dir, `${uid()}-${path.basename(name).replace(/[^\w.\- ()]/g, '_').slice(-80) || 'file'}`)
  return new Promise((resolve, reject) => {
    const out = fs.createWriteStream(file, { flags: 'wx' })
    let size = 0
    const fail = msg => { req.destroy(); out.destroy(); fs.rm(file, { force: true }, () => {}); reject(new Error(msg)) }
    req.on('data', d => { if ((size += d.length) > 1e9) fail('Files can be up to 1 GB.') })
    req.on('error', () => fail('The upload was interrupted.'))
    out.on('error', e => fail(e.message))
    out.on('finish', () => resolve({ ...describe(file), name: path.basename(name) }))
    req.pipe(out)
  })
}

/** Continue a conversation in the real command line, for anything that only works there. */
export function openTerminal(cmd, args, cwd, env) {
  const quote = s => `"${s}"`
  if ([cmd, ...args].some(s => /["%\r\n]/.test(s))) throw new Error('That can’t be opened in a terminal.')
  // `start` gives it a real console window of its own; anything else would leave it without a keyboard.
  spawn('cmd.exe', ['/d', '/c', `start "" ${[cmd, ...args].map(quote).join(' ')}`], { cwd, env, windowsVerbatimArguments: true, detached: true, stdio: 'ignore', windowsHide: true }).unref()
}
