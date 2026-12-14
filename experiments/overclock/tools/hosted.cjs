// Intercept all browser requests locally. Use the two origin handlers from
// the ajf.io checkout when supplied, including the real response headers.
const {readFileSync} = require('node:fs')
const path = require('node:path')
const {pathToFileURL} = require('node:url')
const assert = require('node:assert/strict')

module.exports = async function hosted(page) {
  const host = 'https://experiments.ajf.io'
  const base = '/overclock/'
  const handlers = process.env.AJF_HANDLERS
  const load = name => import(pathToFileURL(path.resolve(handlers, name)))
  const redirect = handlers && (await load('index_redirect.mjs')).handler
  const headers = handlers && (await load('security_cache_headers.mjs')).handler
  const types = {'.html':'text/html', '.css':'text/css', '.js':'text/javascript',
    '.mp3':'audio/mpeg', '.png':'image/png', '.jpg':'image/jpeg', '.woff2':'font/woff2'}
  const failures = []
  const requested = new Set()
  page.on('console', msg => { if(msg.type()==='error') failures.push(msg.text()) })
  await page.route('**/*', async route => {
    const url = new URL(route.request().url())
    try {
      assert.equal(url.origin,host)
      const request = {uri:url.pathname}
      const response = {headers:{}}
      const event = {Records:[{cf:{request,response}}]}
      if (redirect) await redirect(event)
      else if (['/overclock',base].includes(request.uri)) request.uri = base+'index.html'
      assert(request.uri.startsWith(base), 'Request escaped /overclock/')
      const file = request.uri.slice(base.length)
      const contentType = types[path.extname(file)]
      assert(contentType, 'Unexpected resource '+file)
      const body = readFileSync(path.join('dist',file))
      requested.add(file)
      if (headers) await headers(event)
      const fields = Object.fromEntries(Object.entries(response.headers).map(([k,v])=>[k,v[0].value]))
      // Chrome probes the MP3 with a range request before allowing seeks.
      fields['accept-ranges']='bytes'
      const range=/^bytes=(\d+)-(\d*)$/.exec(route.request().headers().range || '')
      if (range) {
        const start=Number(range[1])
        const end=range[2] ? Math.min(Number(range[2]),body.length-1) : body.length-1
        assert(start<=end,'Invalid range')
        fields['content-range']='bytes '+start+'-'+end+'/'+body.length
        await route.fulfill({status:206, contentType, headers:fields, body:body.subarray(start,end+1)})
      } else {
        await route.fulfill({status:200, contentType, headers:fields, body})
      }
    } catch (error) {
      failures.push(url.pathname+' '+error.message)
      await route.abort()
    }
  })
  for (const suffix of ['/', '/index.html', '']) {
    requested.clear()
    const response = await page.goto(host+'/overclock'+suffix,{waitUntil:'load'})
    await page.evaluate(()=>document.fonts.ready)
    await page.waitForFunction(()=>document.querySelector('audio').readyState>=2)
    for(const file of ['index.html','style.css','overclock.js','assets/boot.png',
      'assets/overclock.mp3','assets/plex-mono-500.woff2','assets/schibsted-grotesk-latin-wght-normal.woff2']){
      assert(requested.has(file), 'Missing '+file+' on '+page.url())
    }
    if (!suffix) {
      // A link unfurler only sees the original HTML. Fetch the preview separately.
      assert(!requested.has('assets/overclock-card.jpg'))
      const card = await page.evaluate(async html => {
        const head = new DOMParser().parseFromString(html, 'text/html').head
        const og = key => head.querySelector('meta[property="og:'+key+'"]').content
        const twitter = key => head.querySelector('meta[name="twitter:'+key+'"]').content
        const image = new Image()
        image.src = og('image')
        await image.decode()
        return {
          canonical:head.querySelector('link[rel="canonical"]').getAttribute('href'),
          url:og('url'), image:og('image'), twitterImage:twitter('image'), type:twitter('card'),
          declared:[Number(og('image:width')), Number(og('image:height'))],
          actual:[image.naturalWidth, image.naturalHeight]
        }
      }, (await response.text()).split('</head>')[0])
      assert.equal(card.canonical,host+'/overclock')
      assert.equal(card.url,card.canonical)
      assert.equal(card.type,'summary_large_image')
      assert.equal(card.image,host+base+'assets/overclock-card.jpg')
      assert.equal(card.twitterImage,card.image)
      assert.deepEqual(card.declared,[1200,630])
      assert.deepEqual(card.actual,card.declared)
      console.log('OK static social preview',card.image)
    }
    assert.deepEqual(failures,[])
    console.log('OK',page.url(),handlers?'with ajf.io handlers':'with local index rewrite')
  }
  return failures
}
