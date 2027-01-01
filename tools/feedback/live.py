"""Build an optional live-update adapter from public build output, in memory only."""
from hashlib import sha256
import json
from typing import NamedTuple


class Bundle(NamedTuple):
    html: bytes
    version: str
    modules: bytes = b''


def digest(data):
    return sha256(data).hexdigest()[:20]


# A change to the page, renderer, app or adapter needs a normal page load.
# Compatible simulations validate the current state with the NEW reader before
# changing any live bindings. Keep the existing camera and frame loop.
HOOK = b"""
  // Read the active village at capture time, including visits and live updates.
  // Pack synchronously, before compression yields or the next tick runs.
  const replayAnimals=['fox','deer','bear','rabbit','horse','cow','sheep'];
  window.previewReplay = () => {
    const subject=selection?.animal ? -1-replayAnimals.indexOf(selection.animal) : selection?.person||0;
    const place=selection?.inside ? -2-selection.site : selection?.site??-1;
    const pose=[...view.previewPose(),fraction,clock,subject,place,selection?.market?2:+following];
    return Share.encode(v).then(shareCode=>({shareCode,view:pose}));
  };
  if (replayView) {
    const [,,,,,,sub,at,id,place,track]=replayView;
    fraction=sub;
    clock=at;
    v.archive=archive;
    const animal=replayAnimals[-id-1];
    if (animal) {
      view.previewPose(replayView,v,animal);
      open('animals',{animal});
      following=!!track;
      refresh(true);
    } else if (id && V.person(v,id)) {
      inspect(id);
      following=!!track;
      refresh(true);
    } else if (place < -1 && v.map.sites[-place-2]) open('site',{site:-place-2,inside:true});
    else if (v.map.sites[place]) open('site',{site:place,market:track===2});
    view.previewPose(replayView,v,animal);
  }
  window.previewVillage = () => ({
    seed: String(v.map.seed),
    landscape: Land.kinds[v.map.kind],
    kind: String(v.map.kind),
    revision: String(v.map.revision),
    tick: String(v.tick),
  });
  window.applyPreview = (next, engineChanged) => {
    if (engineChanged) {
      const resumed = next.Share.unpack(Share.pack(v));
      const sources = {Land, Village, Models, Landscape, Share};
      for (const [key, current] of Object.entries(sources)) {
        if (!next[key] || Object.keys(current).some(k => !(k in next[key])))
          throw Error('Incompatible update');
      }
      for (const [key, current] of Object.entries(sources)) Object.assign(current, next[key]);
      window.previewResume = v = resumed;
      paint();
      refresh(true);
    }
    document.querySelector('head style').textContent = next.styles;
  };
"""


REPLAY = b"""
  let replayView;
  if (/^#replay[.][a-f0-9]{12}$/.test(location.hash)) {
    try {
      const response=await fetch('/_feedback/replay/'+location.hash.slice(8), {
        headers:{'X-Playtest':'hearthvale'},cache:'no-store'
      });
      if (!response.ok) throw Error();
      const data=await response.json();
      v=await Share.decode(data.shareCode);
      replayView=data.view;
      shared=paused=true;
    } catch {
      $('loading').textContent='This local replay could not be opened.';
      return;
    }
  } else if (location.hash) {
"""
POSE = b"""
  function previewPose(data, world, animal) {
    if (!data) return [...center.toArray(),radius,angle,tilt];
    if (world!==village) sync(world);
    if (data[10]===1 && data[8]) focus=animal || data[8];
    target.fromArray(data);
    center.copy(target);
    zoom=radius=data[3];
    yaw=angle=data[4];
    pitch=tilt=data[5];
  }
  return { previewPose, render, picture,"""


def bundle(project, html, overlay):
    fallback = Bundle(html, digest(html + overlay.encode()))
    if project != 'hearthvale':
        return fallback
    # These boundaries belong to Hearthvale's single-script build. Fail closed
    # to a reload prompt if the build format changes.
    engine = b'const Land = (() => {'
    view = b'function watercolour(renderer) {'
    frame = b'  let last = performance.now();'
    reset = b'      reset(true);'
    if any(html.count(key) != 1 for key in (b'<style>', b'</style>', engine, view, frame, reset)):
        return fallback
    prefix, _, body = html.partition(b'<style>')
    styles, _, body = body.partition(b'</style>')
    head, _, body = body.partition(engine)
    code, _, tail = body.partition(view)
    if not code or frame not in tail or reset not in tail:
        return fallback
    code = engine + code
    # Materials are allocated by the renderer and cannot be replaced in place.
    materials = code.split(b'const Landscape =', 1)[-1].split(b'function distance(', 1)[0]
    shell = digest(prefix + head + tail + materials + overlay.encode() + HOOK + REPLAY + POSE)
    if html.count(b'  if (location.hash) {') != 1 or html.count(b'  return { render, picture,') != 1:
        return fallback
    html = html.replace(b'  if (location.hash) {', REPLAY).replace(b'  return { render, picture,', POSE)
    version = '.'.join((shell, digest(code), digest(styles)))
    modules = (code + b'\nexport {Land,Village,Models,Landscape,Share};\nexport const styles='
               + json.dumps(styles.decode()).encode() + b';\n')
    # Read the transient WebGL buffer only on request in the frame it was painted.
    paint = b'    const yaw = view.render(v, v.tick + fraction, dt, clock, selection);'
    if html.count(paint) == 1:
        html = html.replace(paint, paint + b"\n    window.previewFrame?.(document.getElementById('scene'));")
    html = html.replace(frame, HOOK + frame).replace(
        reset, b'      if (window.previewResume !== v) reset(true); else window.previewResume = null;')
    return Bundle(html, version, modules)
