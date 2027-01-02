const {test} = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const vm = require('node:vm');
const script = new vm.Script(readFileSync(__dirname + '/site-analytics.js', 'utf8'));
const origin = 'https://experiments.ajf.io';

function visit({
  slug = 'sample', url = origin + '/' + slug + '/', choice = 'yes', nav = {}, frame = false,
  launch = '2027-01-01', referrer = '', session = new Map(), date = '2027-01-01T13:30:00Z',
} = {}) {
  const listeners = {}, scripts = [], buttons = [{}, {}];
  let banner;
  const document = {
    currentScript: {dataset: {experiment: slug, launch}}, referrer,
    addEventListener(name, fn) { listeners[name] = fn; },
    head: {append: s => scripts.push(s)},
    body: {append: host => { banner = host; }},
    getElementById: id => id === 'analytics-choice' ? banner : null,
    createElement: () => ({
      style: {}, addEventListener() {}, remove() { banner = null; },
      attachShadow: () => ({querySelectorAll: () => buttons}),
    }),
  };
  const window = {addEventListener: document.addEventListener};
  window.top = frame ? {} : window;
  script.runInNewContext({
    location: new URL(url), URL, URLSearchParams, document, window,
    navigator: {onLine: true, ...nav},
    Date: class extends Date { constructor() { super(date); } },
    localStorage: { getItem: () => choice, setItem(k,v) { choice = v; } },
    sessionStorage: {
      setItem: (k,v) => session.set(k,v), getItem: k => session.get(k),
      removeItem: k => session.delete(k),
    },
  });
  listeners.DOMContentLoaded?.();
  const calls = () => Array.from(window.dataLayer || [], args => Array.from(args));
  return {window, document, listeners, buttons, scripts, calls,
    withdraw() { choice = 'no'; listeners.storage({key:'experiments.analytics.v1'}); },
    config: () => calls().find(a => a[0] === 'config')?.[2],
    events: () => calls().filter(a => a[0] === 'event').map(a => a[1]),
  };
}

test('one clean view, start and outcome per document, no share state or arbitrary payloads', () => {
  for (const path of ['/sample', '/sample/', '/sample/index.html']) {
    const p = visit({url: origin + path + '?_gl=secret#saved', referrer:'https://ajfisher.me/post/?secret=1'});
    assert.equal(p.scripts.length, 1);
    assert.equal(p.config().send_page_view, false);
    assert.equal(p.config().page_location, origin + '/sample/');
    assert.equal(p.config().page_referrer, 'https://ajfisher.me');
    assert.equal(p.config().experiment_entry, 'Blog');
    assert.equal(p.config().experiment_slug, 'sample');
    assert.equal(p.config().experiment_age, 'Day 2');
    for (const name of ['complete','start','start','secret','complete','complete','share','download']) {
      p.window.experimentAction(name, {score: 'secret'});
    }
    assert.deepEqual(p.events(), ['page_view','experiment_start','experiment_complete','experiment_share','experiment_download']);
    assert.equal(p.calls().find(a => a[1] === 'experiment_start')[2].experiment_starts, 1);
    assert.doesNotMatch(JSON.stringify(p.calls()), /secret|saved|score/);
  }
});

test('private, local, offline and embedded visits stay silent', () => {
  for (const options of [{nav:{onLine:false}}, {nav:{globalPrivacyControl:true}},
    {nav:{doNotTrack:'1'}}, {frame:true}, {choice:'no'}, {url:'file:///sample/index.html'},
    {url:'http://localhost:8000/sample/'}, {url:origin+'/sample/offline.html'},
    {url:'https://experiments.ajf.io.example.com/sample/'}, {url:origin+'/other/'}]) {
    const p = visit(options);
    p.window.experimentAction?.('start');
    assert.equal(p.scripts.length, 0);
    assert.deepEqual(p.calls(), []);
    assert.equal(p.buttons[0].onclick, undefined);
  }
});

test('no queue or tag until opt-in, no replay, withdrawal stops actions', () => {
  const p = visit({choice:null});
  p.window.experimentAction('start');
  assert.equal(p.scripts.length, 0);
  assert.deepEqual(p.calls(), []);
  p.buttons[0].onclick();
  assert.deepEqual(p.events(), ['page_view']);
  p.window.experimentAction('start');
  p.withdraw();
  p.window.experimentAction('complete');
  assert.equal(p.window['ga-disable-G-CPBBDZJVXJ'], true);
  assert.deepEqual(p.events(), ['page_view','experiment_start']);
  const declined = visit({choice:null});
  declined.buttons[1].onclick();
  declined.window.experimentAction('start');
  assert.equal(declined.scripts.length, 0);
  assert.deepEqual(declined.calls(), []);
});

test('gallery selection is scoped to a card and the next matching visit', () => {
  const session = new Map();
  const p = visit({url:origin,slug:'gallery',session});
  const target = {closest: () => ({dataset:{project:'sample'}})};
  const click = {type:'click',isTrusted:true,target};
  p.listeners.click({...click,isTrusted:false});
  p.listeners.click({...click,defaultPrevented:true});
  p.listeners.auxclick({...click,type:'auxclick',button:2});
  p.listeners.click(click);
  assert.deepEqual(p.events(), ['page_view']);
  const project = visit({session});
  assert.equal(project.config().experiment_entry, 'Gallery');
  assert.deepEqual(project.events(), ['page_view','experiment_select']);
  assert.equal(project.calls().at(-1)[2].experiment_slug, 'sample');
  assert.equal(project.calls().at(-1)[2].page_location, origin + '/');
  const reload = visit({session});
  assert.equal(reload.config().experiment_entry, 'Direct or unknown');
  assert.deepEqual(reload.events(), ['page_view']);
  p.listeners.auxclick({...click,type:'auxclick',button:1});
  assert.deepEqual(p.events(), ['page_view','experiment_select']);
  assert.equal(visit({session}).config().experiment_entry, 'Direct or unknown');
});

test('launch week ends at Melbourne midnight', () => {
  assert.equal(visit({date:'2027-01-07T12:59:59Z'}).config().experiment_age, 'Day 7');
  assert.equal(visit({date:'2027-01-07T13:00:00Z'}).config().experiment_age, 'Later');
});
