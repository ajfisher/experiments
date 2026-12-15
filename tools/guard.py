"""Run one collection job at a time, tracking the process tree including detached browsers."""
import fcntl, os, time, sys, subprocess, selectors, signal, tempfile
from pathlib import Path

BUDGET = 4*1024*1024  # KiB
LOCK = Path(tempfile.gettempdir()) / 'ajf-experiments-worker.lock'
handle = LOCK.open('a+')
fcntl.flock(handle, fcntl.LOCK_EX|fcntl.LOCK_NB)
handle.seek(0)
last = set(map(int, handle.read().split()))
def table():
    lines = subprocess.check_output(['ps','-axo','pid=,ppid=,pgid=,rss=,%cpu=,command='],text=True).splitlines()
    out = {}
    for ln in lines:
        p = ln.split(None,5)
        if len(p)>=5:
            out[int(p[0])] = (int(p[1]),int(p[2]),int(p[3]),float(p[4]),p[5] if len(p)>5 else '')
    return out
def say(*a):
    print(*a, flush=True)
markers = ['--gallery-worker'] + [f'--{p.name}-worker' for p in (Path(__file__).resolve().parents[1]/'experiments').iterdir() if p.is_dir()]
stale = [(i,x[4][:90]) for i,x in table().items()
         if i in last or x[1] in last or ('Chrome' in x[4] and any(m in x[4] for m in markers))]
if stale:
    raise SystemExit(f'Previous workers still alive {stale}')
args=sys.argv[1:]
focused = args[0]=='focused'
job = subprocess.Popen(args[1:], stdout=subprocess.PIPE, stderr=subprocess.STDOUT, start_new_session=True, bufsize=0)
say('Started PGID',job.pid,'with 4096 MiB ceiling',args)
groups={job.pid}
known={job.pid}
def snapshot():
    tab=table()
    while True:
        prev=len(known)
        for i,(pp,g,*_) in tab.items():
            if i in known or pp in known or g in groups:
                known.add(i)
                if g==i: groups.add(g)
        if len(known)==prev: break
    handle.seek(0)
    handle.truncate()
    handle.write(' '.join(map(str,known|groups)))
    handle.flush()
    return {i:x for i,x in tab.items() if i in known}
def stop(*_):
    for g in groups:
        try: os.killpg(g,signal.SIGKILL)
        except ProcessLookupError: pass
        except PermissionError as error: say("Signal error", error)
    for i in known:
        try: os.kill(i,signal.SIGKILL)
        except ProcessLookupError: pass
        except PermissionError as error: say("Signal error", error)
signal.signal(signal.SIGTERM, lambda *_: sys.exit(143))
watch=selectors.DefaultSelector()
watch.register(job.stdout, selectors.EVENT_READ)
peak=0
progress=report=time.monotonic()
tail=''
history=[]
failed=False
try:
    while True:
        for key,_ in watch.select(.08 if not history else .25):
            raw=os.read(key.fd,8192)
            if raw:
                progress=time.monotonic()
                tail=(tail+raw.decode(errors='replace'))[-400:]
                sys.stdout.buffer.write(raw)
                sys.stdout.buffer.flush()
            else: watch.unregister(key.fd)
        workers=snapshot()
        rss=sum(x[2] for x in workers.values())
        peak=max(peak,rss)
        now=time.monotonic()
        history=[(s,r) for (s,r) in history if now-s<1.5]
        runaway = any(rss-r>1100*1024 for s,r in history if rss>1800*1024)
        history.append((now,rss))
        cpu=sum(x[3] for x in workers.values())
        if rss>BUDGET or runaway or (focused and now-progress>15) or (now-progress>90 and cpu<1):
            say('STOP',groups,'RSS',rss,'KiB',cpu,'CPU',tail)
            stop()
            failed=True
            break
        if job.poll() is not None:
            break
        if now-report>12:
            say('PGID',sorted(groups),'RSS',rss//1024,'MiB CPU',cpu,'last output',round(now-progress,1),'s ago')
            report=now
finally:
    if job.poll() is None: stop()
    result=job.wait(timeout=4)
    left=snapshot()
    if left:
        time.sleep(.35)
        left=snapshot()
    if left:
        say('Cleaning up',list(left))
        stop()
        time.sleep(.4)
        left=snapshot()
    if left: raise SystemExit(f'Workers remain {left}')
    sys.stdout.buffer.write(job.stdout.read())
    say('Exit',result,'peak RSS',peak//1024,'MiB. Verified groups',sorted(groups),'and children exited.')
    handle.seek(0)
    handle.truncate()
sys.exit(result or int(failed))
