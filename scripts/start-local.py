"""Launch the verified static frontend and optional scientific API on loopback.

Own only the two children created here. Never terminate an existing service.
No camera starts automatically. Ctrl+C releases both child processes.
"""
import argparse
from pathlib import Path
import shutil
import socket
import subprocess
import sys
import time
import urllib.request
import webbrowser

ROOT = Path(__file__).resolve().parents[1]


def require_free_port(port):
    with socket.socket() as probe:
        try:
            probe.bind(('127.0.0.1', port))
        except OSError as error:
            raise RuntimeError(f'Port {port} is already in use. Close its owner yourself or use your existing Peer session; nothing was stopped.') from error


def ready(url):
    try:
        with urllib.request.urlopen(url, timeout=1) as response:
            return response.status == 200
    except OSError:
        return False


def stop_children(children):
    for child in reversed(children):
        if child.poll() is None:
            if sys.platform=='win32':
                # Windows venv redirectors may create an interpreter child.
                # Stop only this owned PID tree, never a port owner or image name.
                subprocess.run(['taskkill','/PID',str(child.pid),'/T','/F'],
                               stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,
                               creationflags=subprocess.CREATE_NO_WINDOW,check=False)
            else:
                child.terminate()
    for child in reversed(children):
        try:
            child.wait(timeout=5)
        except subprocess.TimeoutExpired:
            child.kill()
            child.wait(timeout=5)


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--no-browser',action='store_true')
    parser.add_argument('--smoke-seconds',type=int,default=0,help='Exit gracefully after N seconds; for verification only')
    args=parser.parse_args()
    if not 0 <= args.smoke_seconds <= 300:
        raise RuntimeError('Smoke duration must be 0–300 seconds')
    node=shutil.which('node')
    if not node or not (ROOT/'dist/index.html').is_file():
        raise RuntimeError('Run Start-Peer.ps1 -Install first; Node and a verified build are required.')
    for port in [4173,4174]:require_free_port(port)
    children=[]
    flags=getattr(subprocess,'CREATE_NO_WINDOW',0) if sys.platform=='win32' else 0
    try:
        for command in [[sys.executable,'-u','local_engine/server.py'],[node,'scripts/serve.mjs']]:
            children.append(subprocess.Popen(command,cwd=ROOT,creationflags=flags))
        deadline=time.monotonic()+30
        while not (ready('http://127.0.0.1:4173/') and ready('http://127.0.0.1:4174/health')):
            if any(c.poll() is not None for c in children):raise RuntimeError('A Peer process exited during startup. See the error above.')
            if time.monotonic()>deadline:raise RuntimeError('Startup timed out. No existing process was terminated.')
            time.sleep(.2)
        print('Peer Local v0.2.0 ready: http://127.0.0.1:4173/#/live',flush=True)
        print('Python API: 127.0.0.1:4174. Keep this terminal open; Ctrl+C stops both owned processes.',flush=True)
        if not args.no_browser:webbrowser.open('http://127.0.0.1:4173/#/live')
        until=time.monotonic()+args.smoke_seconds if args.smoke_seconds else None
        while until is None or time.monotonic()<until:
            if any(c.poll() is not None for c in children):raise RuntimeError('A Peer process stopped. Closing the other owned process.')
            time.sleep(.2)
    except KeyboardInterrupt:
        print('\nStopping Peer Local.',flush=True)
    finally:
        stop_children(children)


if __name__=='__main__':
    try:main()
    except Exception as error:
        print(f'Peer Local: {error}',file=sys.stderr)
        raise SystemExit(1)
