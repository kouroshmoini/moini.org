/* Progressive project exploration. Source data and all original figures remain readable without JS. */
(() => {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  function setupCorridorFilm(stage) {
    const film = stage.querySelector('.corridor-film');
    const fallback = stage.querySelector('.corridor-film-fallback');
    const stallAfter = 3500;
    let inView = false;
    let monitor;
    let lastTime;
    let lastFrameCount;
    let lastProgress;
    let playPending = false;
    let fallbackLoading = false;
    let fallbackReady = false;
    let retryFallbackAt = 0;

    function shouldPlay() {
      return inView && !document.hidden && !reduce.matches && !fallbackReady;
    }

    async function loadFallback() {
      if (fallbackReady || fallbackLoading || performance.now() < retryFallbackAt) return;
      fallbackLoading = true;
      let objectURL;
      try {
        const urls = Array.from({length: Number(fallback.dataset.parts)}, (_, index) =>
          fallback.dataset.src + String(index).padStart(2, '0') + '.bin');
        const parts = await Promise.all(urls.map(async url => {
          const response = await fetch(url);
          if (!response.ok) throw new Error('Animation data is unavailable');
          return response.arrayBuffer();
        }));
        objectURL = URL.createObjectURL(new Blob(parts, {type: 'image/webp'}));
        fallback.src = objectURL;
        await fallback.decode();
        fallbackReady = true;
        syncPlayback();
      } catch {
        fallback.removeAttribute('src');
        if (objectURL) URL.revokeObjectURL(objectURL);
        retryFallbackAt = performance.now() + 8000;
      } finally {
        fallbackLoading = false;
      }
    }

    async function resumeFilm() {
      if (!shouldPlay()) return;
      if (film.error || film.networkState === HTMLMediaElement.NETWORK_NO_SOURCE) {
        loadFallback();
        return;
      }
      if (!film.paused || playPending) return;

      film.muted = true;
      playPending = true;
      try {
        await film.play();
      } catch (error) {
        if (shouldPlay() && error.name !== 'AbortError') loadFallback();
      } finally {
        playPending = false;
      }
    }

    function checkProgress() {
      if (!shouldPlay()) return;
      // Browsers can stop advancing a video without firing a pause event.
      const now = performance.now();
      const time = film.currentTime;
      const quality = film.getVideoPlaybackQuality?.();
      const frames = quality ? quality.totalVideoFrames - quality.droppedVideoFrames : 0;
      if (time !== lastTime && (!lastFrameCount || frames !== lastFrameCount)) {
        lastProgress = now;
      } else if (now - lastProgress >= stallAfter) {
        loadFallback();
      }
      lastTime = time;
      lastFrameCount = frames;
      resumeFilm();
    }

    function syncPlayback() {
      film.autoplay = !reduce.matches && !fallbackReady;
      film.hidden = fallbackReady;
      fallback.hidden = !fallbackReady || reduce.matches;
      if (!shouldPlay()) {
        clearInterval(monitor);
        monitor = undefined;
        if (reduce.matches || fallbackReady) film.pause();
        return;
      }
      if (!monitor) {
        lastTime = film.currentTime;
        lastFrameCount = 0;
        lastProgress = performance.now();
        monitor = setInterval(checkProgress, 750);
      }
      resumeFilm();
    }

    film.addEventListener('pause', resumeFilm);
    film.addEventListener('loadeddata', resumeFilm);
    film.addEventListener('error', () => { if (shouldPlay()) loadFallback(); }, true);
    reduce.addEventListener('change', syncPlayback);
    window.addEventListener('pageshow', syncPlayback);
    document.addEventListener('visibilitychange', syncPlayback);

    if ('IntersectionObserver' in window) {
      const observer = new IntersectionObserver(([entry]) => {
        inView = entry.isIntersecting;
        syncPlayback();
      });
      observer.observe(stage);
    } else {
      const updateVisibility = () => {
        const bounds = stage.getBoundingClientRect();
        inView = bounds.bottom > 0 && bounds.top < innerHeight;
        syncPlayback();
      };
      window.addEventListener('scroll', updateVisibility, {passive: true});
      window.addEventListener('resize', updateVisibility);
      updateVisibility();
    }
    syncPlayback();
  }

  document.querySelectorAll('[data-project-map]').forEach(root => {
    const stage = root.querySelector('.project-map-stage');
    if (stage?.querySelector('.corridor-film')) setupCorridorFilm(stage);
    const markers = [...stage.querySelectorAll('.map-hotspot')];
    let selected;
    let hovered;
    let focused;

    function render() {
      for (const marker of markers) {
        marker.classList.toggle('is-previewed', marker === (selected || hovered || focused));
        marker.setAttribute('aria-expanded', String(marker === selected));
      }
    }
    function clear() {
      selected = hovered = focused = null;
      render();
    }
    for (const marker of markers) {
      marker.setAttribute('role', 'button');
      marker.setAttribute('aria-controls', marker.querySelector('img').id);
      marker.addEventListener('pointerenter', event => {
        if (event.pointerType !== 'touch') { hovered = marker; render(); }
      });
      marker.addEventListener('pointerleave', () => { hovered = null; render(); });
      marker.addEventListener('focus', () => { focused = marker; render(); });
      marker.addEventListener('blur', () => { focused = null; render(); });
      marker.addEventListener('click', event => {
        if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        if (selected === marker) clear();
        else { selected = marker; render(); }
      });
      marker.addEventListener('keydown', event => {
        if (event.key === ' ') { event.preventDefault(); marker.click(); }
      });
    }
    root.addEventListener('keydown', event => { if (event.key === 'Escape') clear(); });
    render();
  });
  document.querySelectorAll('[data-landuse]').forEach(root=>{
    const buttons=[...root.querySelectorAll('[data-landuse-id]')];
    buttons.forEach(button=>button.addEventListener('click',()=>{
      buttons.forEach(item=>item.setAttribute('aria-pressed',String(item===button)));
      root.querySelector('.landuse-explanation').textContent=button.dataset.description;
    }));
  });
  if(!('IntersectionObserver' in window))return;
  const observer=new IntersectionObserver(entries=>entries.forEach(entry=>{
    if(!entry.isIntersecting)return;
    entry.target.classList.add('data-in-view');observer.unobserve(entry.target);
    if(reduce.matches)return;
    // Values stay at their source figures; only the bar shapes animate.

  }),{threshold:.2});
  document.querySelectorAll('[data-landuse],.proposal-statistics').forEach(el=>observer.observe(el));
})();
