/* Browser regression checks. Run after a Jekyll build with Playwright installed. */
const { chromium, firefox, webkit } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
// Serve the built site on an available loopback port on each test OS.
async function serveBuild() {
  const server = require('http-server').createServer({root: '_site', cache: -1});
  await new Promise((resolve, reject) => {
    server.server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  server.server.unref();
  return 'http://127.0.0.1:' + server.server.address().port;
}
const routes = [
  '/', '/blog/', '/about/', '/projects/chinatown-gateway/',
  '/2025/05/01/transit-led-brownfield-redevelopment-in-hochelaga-maisonneuve/',
  '/2025/04/14/muskrat-falls-a-case-study-in-megaproject-mismanagement/'
];
const sizes = [
  {name:'laptop',width:1280,height:800,minPageWidth:1150,minReportWidth:900},
  {name:'desktop',width:1440,height:1000,minPageWidth:1300,minReportWidth:980},
  {name:'short-desktop',width:1920,height:720},
  {name:'full-hd',width:1920,height:1080,minPageWidth:1700,minReportWidth:1200},
  {name:'wide',width:2560,height:1440,minPageWidth:2050,minReportWidth:1300},
  {name:'tablet',width:768,height:1024},
  {name:'small-phone',width:320,height:568},
  {name:'iphone-se',width:375,height:667},
  {name:'android-size',width:412,height:915},
  {name:'iphone',width:390,height:844},
  {name:'iphone-large',width:430,height:932},
  {name:'landscape',width:844,height:390}
];
function corridorIsMoving() {
  const video = document.querySelector('.corridor-film');
  const image = document.querySelector('.corridor-film-fallback');
  return (!video.paused && video.currentTime > .1) ||
    (!image.hidden && image.src.startsWith('blob:') && image.complete && image.naturalWidth > 0);
}

// Check the selected drawing as well as the text readers see alongside it.
async function checkPlanningFigures(page, base) {
  await page.goto(base + routes[5] + '#regional-network');
  const network = page.locator('#regional-network');
  const first = network.getByRole('tab', {name: 'Muskrat Falls', exact: true});
  await first.press('End');
  assert.equal(await network.getByRole('tab', {selected: true}).textContent(), 'Maritime Link');
  const tabColors = await network.getByRole('tab').evaluateAll(tabs =>
    tabs.map(tab => [tab.getAttribute('aria-selected'), getComputedStyle(tab).backgroundColor]));
  for (const [selected, fill] of tabColors) {
    assert.equal(fill === 'rgb(242, 202, 69)', selected === 'true', 'Only the selected study tab has a yellow fill');
  }
  assert.match(await network.getByRole('tabpanel').textContent(), /180 km subsea/);
  const svg = network.locator('svg');
  // The Northern Peninsula is well clear of the other link and the station.
  const box = await svg.boundingBox();
  await svg.click({position: {x: box.width * 313.2 / 560, y: box.height * 235.4 / 506}});
  assert.equal(await network.getByRole('tab', {selected: true}).textContent(), 'Labrador–Island Link');
  assert.equal(await network.locator('.trace-lil').evaluate(el => el.getAnimations().length), 0);

  const costs = page.locator('#cost-comparison');
  for (const [label, total] of [['2012 approval', 7.4], ['2020 inquiry', 12.7], ['Including Maritime Link', 14.45]]) {
    await costs.getByRole('tab', {name: label}).click();
    const plotted = await costs.locator('.cost-bar').evaluate(bar => {
      const lengths = Array.from(bar.children, segment => segment.getBoundingClientRect().width);
      return 15 * lengths.reduce((sum, length) => sum + length, 0) / bar.getBoundingClientRect().width;
    });
    assert.ok(Math.abs(plotted - total) < .02, label + ' must use the common 15-billion scale');
  }

  await page.goto(base + routes[4] + '#grade-comparison');
  const grade = page.locator('#grade-comparison');
  for (const [label, percent] of [['6% reference', 6], ['L’Assomption near 14%', 14]]) {
    await grade.getByRole('tab', {name: label}).click();
    const plotted = await grade.locator('.grade-section').evaluate(line => {
      const matrix = line.getScreenCTM();
      const start = line.getPointAtLength(0).matrixTransform(matrix);
      const end = line.getPointAtLength(line.getTotalLength()).matrixTransform(matrix);
      return 100 * (start.y - end.y) / (end.x - start.x);
    });
    assert.ok(Math.abs(plotted - percent) < .05, label + ' must plot the actual rise over run');
  }
  const heights = page.locator('#height-comparison');
  await heights.getByRole('tab', {name: 'Upper end'}).click();
  assert.deepEqual(await heights.locator('.height-high:visible').allTextContents(), ['4', '6', '12']);
  assert.ok(await heights.locator('.upper-floor').evaluateAll(floors => floors.every(el => getComputedStyle(el).opacity === '1')));

  await page.goto(base + routes[3] + '#market-pilot');
  const market = page.locator('#market-pilot');
  await market.locator('.pin-seating').click();
  assert.equal(await market.getByRole('tab', {selected: true}).textContent(), '2 · Seating');
  const vendor = market.getByRole('tab', {name: '3 · Vendor edge'});
  await vendor.press('End');
  assert.match(await market.getByRole('tabpanel').textContent(), /hospital access/);
  await page.emulateMedia({media: 'print'});
  assert.equal(await market.locator('.study-note:visible').count(), 3);
  await page.emulateMedia({media: 'screen'});
}

(async () => {
  await fs.mkdir('ui-checks', {recursive:true});
  const base = process.env.UI_BASE_URL || await serveBuild();
  let checked = 0;
  for (const [name, engine] of Object.entries({chromium, firefox, webkit})) {
    if (process.env.UI_BROWSER && name !== process.env.UI_BROWSER) continue;
    const browser = await engine.launch({channel: process.env.UI_CHANNEL || undefined});
    try {
      for (const size of sizes) {
        const context = await browser.newContext({
          viewport:{width:size.width,height:size.height},
          isMobile:name !== 'firefox' && size.width<900, hasTouch:size.width<900, deviceScaleFactor:1
        });
        const page = await context.newPage();
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        for (const theme of ['light','dark']) {
          await page.emulateMedia({colorScheme:theme});
          for (let i=0;i<routes.length;i++) {
            const response=await page.goto(base+routes[i],{waitUntil:'networkidle'});
            assert.ok([200,304].includes(response.status()), 'Page must load or validate its cached content');
            await page.locator('h1').waitFor();
            assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth+1),true,name+' '+size.name+' '+routes[i]+' overflow');
            const readingSurface = await page.locator('main').evaluate(main => {
              const backing = getComputedStyle(main, '::before');
              const column = main.querySelector(':scope > .post, :scope > .about-page') || main;
              return backing.backgroundColor === getComputedStyle(document.body).backgroundColor &&
                Math.abs(parseFloat(backing.width) - column.getBoundingClientRect().width) < 1;
            });
            assert.ok(readingSurface, 'Keep moving dots outside the reading column on ' + routes[i]);
            const surface = await page.locator('body').boundingBox();
            const wordmark = page.locator('.wordmark-name');
            assert.ok(await wordmark.evaluate(el => parseFloat(getComputedStyle(el).fontSize) >= 20));
            if (i === 0 && size.minPageWidth) {
              const main = await page.locator('main').boundingBox();
              assert.ok(main.width >= size.minPageWidth, size.name + ' needs room for the homepage');
              assert.ok(main.width <= 2113, 'The homepage should keep a maximum width');
              assert.ok(Math.abs(main.x - surface.x - (surface.width - main.width) / 2) < 2);

            }
            if (i === 0) {
              const night = page.locator('.street-night').first();
              await night.waitFor({state:'attached'});
              const clockTime = await night.evaluate(el => el.getAnimations()[0].currentTime);
              await page.waitForFunction(start => document.querySelector('.street-night').getAnimations()[0].currentTime > start, clockTime);
              assert.ok((await page.locator('.street-home').boundingBox()).y < (await page.locator('.post-gallery').boundingBox()).y);
            }
            const fonts = await page.evaluate(async () => {
              await document.fonts.ready;
              return [document.body, document.querySelector('h1'), document.querySelector('.wordmark-name')].map(el => {
                const family = getComputedStyle(el).fontFamily.split(',')[0].replace(/["']/g, '').trim();
                return [...document.fonts].some(face => face.family.replace(/["']/g, '') === family && face.status === 'loaded') ? family : '';
              });
            });
            assert.deepEqual(fonts, ['DM Sans', 'Bricolage Grotesque', 'Bricolage Grotesque']);
            if (i === 0) {
              const dateStyle = await page.locator('.entry-date').first().evaluate(el => {
                const style = getComputedStyle(el);
                return [style.fontFamily.split(',')[0].replace(/["']/g, '').trim(), style.color];
              });
              assert.deepEqual(dateStyle, ['Bricolage Grotesque', theme === 'dark' ? 'rgb(242, 202, 69)' : 'rgb(119, 85, 0)']);
            }
            if (i >= 3) {
              const figures = await page.locator('.post-hero img, .report-figure .figure-art > img, .corridor-film-poster, .network-frame svg, .market-frame img').all();
              const prose = await page.locator('.report-content > p').first().boundingBox();
              assert.ok(figures.length > 0);
              for (const figure of figures) {
                const box = await figure.boundingBox();
                assert.ok(box.width <= prose.width + 2 && box.height <= Math.min(size.height * .8, size.height - 112) + 2,
                  name + ' ' + size.name + ' full artwork must fit both dimensions on ' + routes[i]);
                if (await figure.evaluate(el => el.closest('.report-figure, .post-hero, .project-map-stage') !== null)) {
                  assert.ok(Math.abs(box.x + box.width / 2 - prose.x - prose.width / 2) < 2, 'Centre standalone artwork');
                }
                if (await figure.evaluate(img => img.complete && img.naturalWidth > 0 && !img.matches('.corridor-film-poster'))) {
                  const ratio = await figure.evaluate(img => img.naturalHeight / img.naturalWidth);
                  assert.ok(Math.abs(box.height - ratio * box.width) < 2, 'Artwork should keep its intrinsic proportions');
                }
              }
            }
            if (i === 3) {
              const content = await page.locator('.report-content').boundingBox();
              const paragraph = await page.locator('.report-content > p').first().boundingBox();
              const main = await page.locator('main').boundingBox();
              assert.ok(Math.abs(content.x - main.x - (main.width - content.width) / 2) < 2,
                'Centre the reading column within the page: ' + JSON.stringify({content, main}));
              if (size.minReportWidth) {
                assert.ok(content.width >= size.minReportWidth, size.name + ' needs a wider reading column');
              } else if (size.width <= 430) {
                assert.ok(content.width >= size.width - 46, 'The report should use the available phone width');
              }
              assert.ok(content.width <= 1329);
              assert.ok(paragraph.width >= content.width - 2, 'Prose should fill its reading column');
            }
            const missing=await page.locator('.report-contents a').evaluateAll(links=>links.filter(a=>!document.getElementById(decodeURIComponent(a.hash.slice(1)))).length);
            assert.equal(missing,0,'Missing report section');
            const planes = await page.locator('.ambient-map svg').evaluateAll(svgs => svgs.map(svg => {
              const {a, d, e, f} = svg.getScreenCTM();
              return [a, d, e, f];
            }));
            assert.equal(planes.length, 1);
            assert.ok(Math.abs(planes[0][0] - planes[0][1]) < .001, 'City dots must remain circular');
            if (i === 0 && size.width <= 430) {
              const [scale, , offset] = planes[0];
              const content = await page.locator('main').boundingBox();
              assert.ok(540 * scale + offset < content.x, 'The left lane fits in the phone gutter');
              assert.ok(940 * scale + offset > content.x + content.width, 'The right lane fits in the phone gutter');
            }
            if(size.name==='iphone' || size.name==='desktop') {
              await page.screenshot({path:'ui-checks/'+name+'-'+size.name+'-'+theme+'-'+i+'.png'});
            }
            if (i === 3 && size.name === 'desktop' && theme === 'light') {
              const film = page.locator('.corridor-film');
              const stage = page.locator('.project-map-stage');
              await stage.scrollIntoViewIfNeeded();
              assert.ok(await film.evaluate(v => (v.autoplay || v.hidden) && v.muted && v.hasAttribute('playsinline') && v.loop && !v.controls));
              await page.waitForFunction(corridorIsMoving);
              if (await film.isVisible()) {
                await film.evaluate(v => v.pause());
                await page.waitForFunction(corridorIsMoving);
              }
              await page.locator('h1').scrollIntoViewIfNeeded();
              await page.waitForFunction(() => document.querySelector('.project-map-stage').getBoundingClientRect().top >= innerHeight);
              await stage.scrollIntoViewIfNeeded();
              await page.waitForFunction(corridorIsMoving);

              if (await film.isVisible()) {
                // Some engines present the first frame of the new loop after the first second.
                // Observe playback crossing the end, including engines that cannot seek to it.
                await film.evaluate(v => {
                  let previous = v.currentTime;
                  v.addEventListener('timeupdate', () => {
                    if (previous > v.duration / 2 && v.currentTime < previous - 1) v.dataset.loopObserved = 'true';
                    previous = v.currentTime;
                  });
                  if (v.seekable.length && v.seekable.end(v.seekable.length - 1) >= v.duration - 1) {
                    v.currentTime = v.duration - 1;
                  }
                });
                const duration = await film.evaluate(v => v.duration);
                await page.waitForFunction(() => {
                  const video = document.querySelector('.corridor-film');
                  return video.dataset.loopObserved === 'true' || video.hidden;
                }, null, {timeout: (Number.isFinite(duration) ? duration + 12 : 60) * 1000, polling: 150});
              }
              if (await film.isVisible()) {
                // A stalled video can remain in the playing state without advancing.
                await film.evaluate(v => Object.defineProperty(v, 'currentTime', {value: v.currentTime}));
              }
              await page.locator('.corridor-film-fallback').waitFor({state:'visible'});
              assert.ok(await page.locator('.corridor-film-fallback').evaluate(img => img.complete && img.naturalWidth > 0));
              for (const marker of await page.locator('.map-hotspot').all()) {
                await marker.hover();
                const drawing = marker.locator('.map-stop-thumbnail');
                await drawing.waitFor({state:'visible'});
                assert.ok(await drawing.evaluate(img => img.complete && img.naturalWidth > 0));
              }
            }
            checked++;
          }
        }
        assert.deepEqual(errors, [], name + ' ' + size.name + ' browser errors');
        await context.close();
      }
      const context=await browser.newContext({viewport:{width:390,height:844},isMobile:name !== 'firefox',hasTouch:true});
      const page=await context.newPage();
      const errors=[];
      page.on('pageerror',e=>errors.push(e.message));
      await page.goto(base+routes[3],{waitUntil:'networkidle'});
      await page.locator('.project-map-stage').scrollIntoViewIfNeeded();
      await page.waitForFunction(corridorIsMoving);
      assert.equal(await page.locator('.report-contents').evaluate(e=>e.open),false);
      await page.locator('.report-contents summary').click();
      await page.locator('.report-contents a').nth(1).click();
      assert.equal(await page.locator('.report-contents').evaluate(e=>e.open),false);
      await page.locator('.menu-toggle').click();
      assert.equal(await page.locator('.menu-toggle').getAttribute('aria-expanded'),'true');
      await page.keyboard.press('Escape');
      assert.equal(await page.locator('.menu-toggle').getAttribute('aria-expanded'),'false');
      await page.locator('#themeToggle').click();
      assert.equal(await page.locator('.theme-icon:not([hidden])').count(),1);
      await page.locator('#openSearch').click();
      await page.locator('#searchResults a').first().waitFor();
      await page.locator('#searchInput').press('ArrowDown');
      assert.ok(await page.locator('#searchResults a').first().evaluate(el => el === document.activeElement));
      await page.keyboard.press('ArrowUp');
      assert.ok(await page.locator('#searchInput').evaluate(el => el === document.activeElement));
      await page.keyboard.press('Escape');
      await page.locator('#openSearch').focus();
      await page.keyboard.press('Control+k');
      await page.locator('#searchInput').fill('Chinatown');
      await page.locator('#searchResults a').first().waitFor();
      assert.equal(await page.locator('#searchInput').evaluate(e=>getComputedStyle(e).fontSize),'16px');
      await page.keyboard.press('Escape');
      const markers = page.locator('.map-hotspot');
      for (const marker of await markers.all()) {
        await marker.tap();
        await marker.locator('.map-stop-thumbnail').waitFor({state:'visible'});
        assert.equal(await marker.getAttribute('aria-expanded'), 'true');
      }
      await markers.last().tap();
      await markers.last().locator('.map-stop-thumbnail').waitFor({state:'hidden'});
      const pinned = markers.first();
      await pinned.tap();
      await page.locator('#implementation').scrollIntoViewIfNeeded();
      await pinned.scrollIntoViewIfNeeded();
      assert.equal(await pinned.getAttribute('aria-expanded'), 'true');
      assert.equal(await pinned.locator('.map-stop-thumbnail').isVisible(), true);
      assert.equal(await page.locator('.corridor-preview, .chinatown-visuals img').count(), 0);
      await pinned.press('Escape');
      assert.equal(await pinned.getAttribute('aria-expanded'), 'false');
      const enlargeMap = page.locator('.project-map-stage > .image-enlarge');
      await enlargeMap.scrollIntoViewIfNeeded();
      const scroll = await page.evaluate(() => scrollY);
      const selectedSrc = await page.locator('.corridor-film-poster').evaluate(img => img.src);
      await enlargeMap.click();
      await page.locator('.viewer-canvas[aria-busy="false"]').waitFor();
      assert.equal(await page.locator('#imageViewer').evaluate(e=>e.open),true);
      assert.equal(await page.evaluate(()=>document.documentElement.classList.contains('modal-open')),true);
      const viewer=await page.locator('#imageViewer').boundingBox();
      assert.ok(viewer.width<=391 && viewer.height<=845,'Viewer must fit phone');
      await page.locator('[data-viewer-zoom]').click();
      assert.equal(await page.locator('[data-viewer-zoom]').getAttribute('aria-pressed'),'true');
      await page.getByRole('button',{name:'Zoom out',exact:true}).click();
      await page.keyboard.press('ArrowRight');
      assert.equal(await page.locator('.viewer-canvas img').evaluate(img=>img.src),selectedSrc);
      assert.equal(await page.locator('[data-viewer-next],[data-viewer-prev]').count(),0);
      await page.locator('.viewer-canvas[aria-busy="false"]').waitFor();
      await page.locator('[aria-label="Close image"]').click();
      await page.waitForFunction(()=>!document.documentElement.classList.contains('modal-open'));
      assert.ok(Math.abs(await page.evaluate(()=>scrollY)-scroll)<3,'Closing image restores reading position');
      await page.goto(base+routes[4],{waitUntil:'networkidle'});
      const story = page.locator('[aria-labelledby="transit-analysis"]');
      assert.equal(await story.locator('.map-essay-entry:visible').count(), 3);
      assert.equal(await story.getByRole('tab').count(), 0);
      assert.equal(await story.locator('.image-enlarge').count(), 3);
      await page.goto(base+'/blog/',{waitUntil:'networkidle'});
      assert.equal(await page.locator('[data-filter], .project-filters').count(), 0);
      const allPosts = await page.locator('.post-index .post-entry > a').evaluateAll(links => links.map(a => a.pathname));
      for (const route of routes.slice(3)) assert.ok(allPosts.includes(route));
      await page.goto(base + '/');
      const recentPosts = await page.locator('.post-gallery .post-entry > a').evaluateAll(links => links.map(a => a.pathname));
      assert.deepEqual(recentPosts, allPosts);
      const traffic = page.locator('.street-traveller');
      assert.equal(await traffic.count(), 5);
      const positions = () => traffic.evaluateAll(items => items.map(el => getComputedStyle(el).transform));
      const initial = await positions();
      await page.waitForFunction(previous => [...document.querySelectorAll('.street-traveller')].every((el, i) => getComputedStyle(el).transform !== previous[i]), initial);
      const scenePause = page.getByRole('button', {name:'Pause motion', exact:true});
      await scenePause.focus();
      await page.keyboard.press('Enter');
      const footerResume = page.getByRole('button', {name:'Resume background motion'});
      assert.equal(await footerResume.getAttribute('aria-pressed'), 'true');
      assert.ok(await traffic.evaluateAll(items => items.every(el => getComputedStyle(el).animationPlayState === 'paused')));
      const phases = await page.locator('.street-scene').evaluate(scene => {
        const layers = ['.street-sunset', '.street-night', '.street-lights'].map(selector => scene.querySelector(selector));
        return [0, .32, .4, .58, .83, 1].map(phase => layers.map(layer => {
          const clock = layer.getAnimations()[0];
          const {delay, duration} = clock.effect.getTiming();
          clock.currentTime = delay + (1 + phase) * duration;
          return Number(getComputedStyle(layer).opacity);
        }));
      });
      assert.deepEqual(phases[0], [0,0,0], 'A daylight frame');
      assert.ok(phases[1][0] > .95 && phases[2][1] > .25 && phases[2][1] < .95, 'Dusk blends gradually into night');
      assert.ok(phases[3][1] > .95 && phases[3][2] > .9, 'The night sky and lamps appear together');
      assert.ok(phases[4][0] > .7, 'Dawn returns before the loop closes');
      assert.deepEqual(phases[5], phases[0]);
      // Sample the stance phase in SVG units. A sliding foot can look like skating even when the legs move.
      for (const walker of await page.locator('.street-walker').all()) {
        const stance = await walker.evaluate(async walker => {
          const shoe = walker.querySelector('.near-leg .walker-shoe');
          const cycle = shoe.getAnimations()[0].effect.getTiming().duration;
          const animations = walker.getAnimations({subtree:true});
          async function sample(phase) {
            for (const animation of animations) {
              const timing = animation.effect.getTiming();
              // Stay mid-route even when a walker's initial stagger exceeds half its trip.
              const tripTime = animation.effect.target === walker ? 1.4 * timing.duration : 0;
              animation.currentTime = tripTime + timing.delay + cycle * (1 + phase);
            }
            await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
            const toScene = walker.ownerSVGElement.getScreenCTM().inverse().multiply(shoe.getScreenCTM());
            return new DOMPoint(0, 1.4).matrixTransform(toScene);
          }
          const plant = await sample(.12), transfer = await sample(.40), swing = await sample(.78);
          return {plant:[plant.x,plant.y], transfer:[transfer.x,transfer.y], swing:[swing.x,swing.y], drift:Math.hypot(plant.x-transfer.x, plant.y-transfer.y), lift:plant.y-swing.y};
        });
        assert.ok(stance.drift < .55, 'The planted shoe stays on one spot on the sidewalk '+JSON.stringify(stance));
        assert.ok(stance.lift > 1.6, 'The swinging shoe clears the sidewalk '+JSON.stringify(stance));
      }
      await footerResume.click();
      await scenePause.scrollIntoViewIfNeeded();
      await page.waitForFunction(() => document.querySelector('.street-night').getAnimations()[0].playState === 'running');
      const dots = await page.locator('.ambient-map-agents').evaluateHandle(layer =>
        [...layer.children].filter(el => Number(el.style.opacity) > .5).map(el => [el, el.getAttribute('cx'), el.getAttribute('cy')]));
      await page.waitForFunction(points => points.some(([el,x,y]) =>
        el.isConnected && (el.getAttribute('cx') !== x || el.getAttribute('cy') !== y)), dots);
      await dots.dispose();
      await page.emulateMedia({reducedMotion:'reduce'});
      assert.ok(await traffic.evaluateAll(items => items.every(el => getComputedStyle(el).animationName === 'none')));
      assert.equal(await page.locator('.street-night').first().evaluate(el => el.getAnimations().length), 0);
      assert.equal(await scenePause.isVisible(), false);
      await page.emulateMedia({reducedMotion:'no-preference'});
      await page.goto(base + '/about/');
      await page.emulateMedia({media:'print'});
      assert.equal(await page.locator('.about-actions').isVisible(), false);
      assert.equal(await page.locator('#education').isVisible(), true);
      await page.emulateMedia({media:'screen'});
      assert.deepEqual(errors,[]);
      await page.emulateMedia({reducedMotion:'reduce'});
      await page.goto(base+routes[4],{waitUntil:'networkidle'});
      assert.equal(await page.locator('.ambient-map-agents').getAttribute('hidden'),'');
      assert.equal(await page.locator('.report-content > p').first().evaluate(e=>e.getAnimations().length),0);
      assert.equal(await page.locator('.proposal-statistics strong').first().evaluate(e=>e.querySelector('[aria-hidden]')!==null),false);
      await checkPlanningFigures(page, base);
      assert.deepEqual(errors, []);
      await context.close();
      const nojs=await browser.newContext({javaScriptEnabled:false,viewport:{width:390,height:844}});
      const nojsPage=await nojs.newPage();
      await nojsPage.goto(base+routes[4]);
      assert.equal(await nojsPage.locator('#primaryNav').isVisible(),true);
      assert.equal(await nojsPage.locator('.report-contents').evaluate(e=>e.open),true);
      assert.ok(await nojsPage.locator('.map-essay-entry:visible').count()>1);
      for (const [route, notes] of [[routes[4], 4], [routes[5], 6], [routes[3], 3]]) {
        await nojsPage.goto(base + route);
        assert.equal(await nojsPage.locator('.study-note:visible').count(), notes);
        assert.equal(await nojsPage.locator('.study-tabs:visible').count(), 0);
      }
      await nojs.close();
      const blockedVideo = await browser.newContext({viewport:{width:390,height:844}});
      const fallbackPage = await blockedVideo.newPage();
      await fallbackPage.route('**/corridor-day-night.mp4', route => route.abort());
      await fallbackPage.goto(base+routes[3]);
      await fallbackPage.locator('.project-map-stage').scrollIntoViewIfNeeded();
      await fallbackPage.locator('.corridor-film-fallback').waitFor({state:'visible'});
      await fallbackPage.waitForFunction(() => {
        const image = document.querySelector('.corridor-film-fallback');
        return image.src.startsWith('blob:') && image.complete && image.naturalWidth > 0;
      });
      assert.equal(await fallbackPage.locator('video').evaluate(v => v.controls), false);
      await fallbackPage.emulateMedia({reducedMotion:'reduce'});
      await fallbackPage.locator('.corridor-film-fallback').waitFor({state:'hidden'});
      assert.equal(await fallbackPage.locator('.corridor-film-poster').isVisible(), true);
      await fallbackPage.emulateMedia({reducedMotion:'no-preference'});
      await fallbackPage.locator('.corridor-film-fallback').waitFor({state:'visible'});
      await blockedVideo.close();
      console.log(name+': responsive layouts, themes, navigation, search, viewer, tabs, reduced motion and no-JS checks passed');
    } finally { await browser.close(); }
  }
  console.log('Verified '+checked+' page / viewport / theme combinations.');
})().catch(error=>{console.error(error);process.exitCode=1});
