// Version 1 stores only mutable state. Land, geometry and paths are regenerated.
// The same compact rows back local autosaves and compressed, serverless links.
const Share = ((land, sim) => {
  const keys =
    'id first last age span home job trait wish from to depart arrive until links withId meeting'.split(
      ' ',
    );
  function pack(v) {
    return JSON.stringify([
      v.map.seed,
      v.map.kind,
      v.tick,
      v.rng,
      v.next,
      v.food,
      v.built,
      v.project ? [v.project.id, v.project.work] : null,
      v.news,
      v.people.map((p) => keys.map((k) => p[k])),
    ]);
  }
  function check(ok) {
    if (!ok) throw Error('Invalid village');
  }
  function unpack(data) {
    check(typeof data === 'string' && data.length <= 32000);
    const [seed, kind, tick, rng, next, food, built, site, news, rows] = JSON.parse(data);
    const int = (n, max = 4294967295, min = 0) => Number.isInteger(n) && n >= min && n <= max;
    check(
      int(seed) &&
        int(kind, 2) &&
        int(tick) &&
        int(rng) &&
        int(next) &&
        Number.isFinite(food) &&
        food >= 0 &&
        food <= 150,
    );
    const map = land.make(seed, kind);
    const plot = (n) => int(n, map.sites.length - 1);
    check(
      Array.isArray(built) &&
        built.length <= map.sites.length &&
        built.every(plot) &&
        new Set(built).size === built.length,
    );
    check(map.sites.every((s) => s.required || built.includes(s.id)));
    check(
      site === null ||
        (Array.isArray(site) && plot(site[0]) && !built.includes(site[0]) && int(site[1], 26)),
    );
    const project = site && { id: site[0], work: site[1] };
    check(
      Array.isArray(news) &&
        news.length <= 24 &&
        news.every(
          (e) =>
            Array.isArray(e) &&
            int(e[0], tick) &&
            typeof e[1] === 'string' &&
            e[1].length < 180 &&
            int(e[2], next - 1),
        ),
    );
    check(Array.isArray(rows) && int(rows.length, 40, 1));
    const v = { map, tick, rng, next, food, built, project, news, people: [] };
    const visible = (i) => built.includes(i) || i === project?.id;
    for (const row of rows) {
      check(Array.isArray(row) && row.length === keys.length);
      const p = Object.fromEntries(keys.map((k, i) => [k, row[i]]));
      check(
        int(p.id, next - 1, 1) &&
          !sim.person(v, p.id) &&
          int(p.first, sim.first.length - 1) &&
          int(p.last, sim.last.length - 1),
      );
      check(int(p.age, 90) && int(p.span, 91, p.age + 1) && int(p.trait, 2) && int(p.wish, 3));
      check(
        built.includes(p.home) &&
          map.sites[p.home].type === 'Cottage' &&
          built.includes(p.job) &&
          visible(p.from) &&
          visible(p.to),
      );
      check(
        int(p.depart, tick, tick - 100) &&
          int(p.arrive, tick + 80, p.depart) &&
          int(p.until, tick + 100, Math.max(tick + 1, p.arrive)),
      );
      check(
        int(p.withId, next - 1) && int(p.meeting, 2) && Array.isArray(p.links) && p.links.length <= 5,
      );
      check(p.links.every((l) => Array.isArray(l) && int(l[0], next - 1, 1) && int(l[1], 6, -6)));
      v.people.push(p);
    }
    check(sim.homes(v).every((h) => v.people.filter((p) => p.home === h.id).length <= 4));
    return v;
  }
  async function encode(v) {
    const input = new Blob([pack(v)]).stream().pipeThrough(new CompressionStream('deflate'));
    const bytes = new Uint8Array(await new Response(input).arrayBuffer());
    return (
      '#v1.' +
      btoa(String.fromCharCode(...bytes))
        .replaceAll('+', '-')
        .replaceAll('/', '_')
        .replaceAll('=', '')
    );
  }
  async function decode(hash) {
    check(hash.length < 16000 && /^#v1\.[\w-]+$/.test(hash));
    const raw = atob(hash.slice(4).replaceAll('-', '+').replaceAll('_', '/'));
    const bytes = Uint8Array.from(raw, (c) => c.charCodeAt(0));
    const reader = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate')).getReader();
    const decoder = new TextDecoder();
    let data = '';
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        data += decoder.decode(value, { stream: true });
        check(data.length <= 32000);
      }
    } finally {
      await reader.cancel();
    }
    return unpack(data + decoder.decode());
  }
  return { pack, unpack, encode, decode };
})(
  typeof module === 'undefined' ? Land : require('./land'),
  typeof module === 'undefined' ? Village : require('./village'),
);
if (typeof module !== 'undefined') module.exports = Share;
