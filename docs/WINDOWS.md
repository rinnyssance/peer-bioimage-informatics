# Peer Local on Windows

Peer Web runs the browser features without Python. Peer Local adds the optional scientific API. Neither mode has scientifically validated biological segmentation or tracking.

## First installation

1. Install Git, Node.js (22.18 verified; supported 20.19+ or 22.12+) and Python **3.12** from their official distributors. Enable the Python launcher when installing Python. Use a normal user account; administrator access is not required for Peer.
2. Open PowerShell in the directory where you want to keep the project. A Git checkout is required by the source/artifact audit; an extracted source ZIP alone does not supply its Git history.
3. Run:

```powershell
git clone https://github.com/rinnyssance/peer-bioimage-informatics.git
Set-Location peer-bioimage-informatics
git switch --detach v0.2.0
.\Start-Peer.ps1 -Install
```

The first run needs Internet access to install pinned packages. It creates `.venv`, runs `npm ci`, installs `local_engine/requirements.txt`, checks dependency consistency, records the lock/requirements hashes inside the ignored environment, and creates a clean verified production build. Existing private files are never copied wholesale into the build.

`git switch --detach v0.2.0` selects the experimental prerelease before installation. The main branch may contain later changes. To contribute, create a separate development branch instead of editing the release tag.

If Python's `py` launcher is unavailable, supply an existing **Python 3.12** executable:

```powershell
.\Start-Peer.ps1 -Install -PythonExe 'C:\Path\To\Python312\python.exe'
```

Do not reuse an environment for another project or silently replace an environment with a different Python version.

## Everyday startup

```powershell
.\Start-Peer.ps1
```

Peer opens **http://127.0.0.1:4173/#/live**. Keep the startup terminal open. **Ctrl+C stops both child process trees created by the launcher**, including Windows virtual-environment interpreter children. Closing/killing the terminal abruptly is not a substitute for a graceful stop. Existing processes are never terminated by port or application name.

| Process | Address | Purpose |
| --- | --- | --- |
| Node static frontend | 127.0.0.1:4173 | Verified React/Vite production output |
| Python API | 127.0.0.1:4174 | CPU scikit-image watershed and supporting scientific Python |

No camera starts automatically. Select the microscope in Live Lab, grant camera permission, and start it explicitly. Browser/driver compatibility varies. The optional engine does not need a GPU, model weights, database or cloud inference service.

The launcher rebuilds from the approved source policy on each startup. It does not change CORS, firewall settings, execution policy, repository visibility or Git history. It checks the dependency-input receipt and asks for another `-Install` run when those inputs change. For development with live source updates, use the manual Vite commands below instead of the static launcher.

## Manual setup and startup

Use this alternative when local/organization PowerShell policy blocks scripts. Do not disable a machine-wide execution policy to run Peer. Inspect downloaded code and follow your organization's policy.

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r local_engine/requirements.txt
.\.venv\Scripts\python.exe -m pip check
npm ci
npm run build
```

Then use two terminals in the project folder:

```powershell
# Terminal 1: optional Python API
.\.venv\Scripts\python.exe -u local_engine/server.py
```

```powershell
# Terminal 2: browser application
npm run preview
```

Open http://127.0.0.1:4173/#/live. For frontend development use `npm run dev` instead of preview; use one frontend process at a time. An already-running Vite process may use4183. Those approved localhost ports remain accepted by the unchanged API; public origins are rejected.

## Troubleshooting

- **Port4173/4174 occupied:** startup fails with a message and leaves the owner alone. Stop a previous Peer launcher with Ctrl+C, or identify and close a conflicting process yourself. Do not kill a process merely because it occupies a port.
- **Another Vite process exists:** reuse its printed URL or stop it intentionally after saving work. The normal launcher uses a static build, not a second Vite development process.
- **Missing/stale packages:** rerun `.\Start-Peer.ps1 -Install`. The script does not install packages automatically during an ordinary start.
- **Engine offline:** check that the Python terminal is still running and click Check local engine on a local page. The hosted page deliberately shows Peer Local installation requirements instead of trying localhost.
- **Camera denied/busy:** check browser/OS permissions and other camera apps. Microscope cameras requiring a proprietary native SDK may not be browser-compatible.
- **Zero detections:** inspect processing evidence, polarity, threshold and size filters. A working camera does not guarantee a scientifically suitable detector.
- **Blank/slow segmentation:** inspect reported limits and service errors; start with a focused640×480 frame. No silent downsampling or cloud fallback occurs.
- **Records lost after closing:** download sessions, original media and metadata before leaving. Automatic draft recovery omits image pixels and is best effort.

`-NoBrowser` suppresses automatic browser opening. `-SmokeSeconds 3 -NoBrowser` is a verification option that starts, checks and gracefully closes the owned services after three seconds; it does not simulate a microscope.
