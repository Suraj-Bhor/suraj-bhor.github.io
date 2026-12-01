(() => {
  const fitDemo = document.querySelector('#video-demo video[data-mobile-poster]');
  if (fitDemo && window.matchMedia('(max-width:680px)').matches) {
    fitDemo.poster = fitDemo.dataset.mobilePoster;
  }
  const datasets = JSON.parse(document.getElementById('gallery-data').textContent);
  const datasetButtons = [...document.querySelectorAll('[data-dataset]')];
  const sampleButtons = [...document.querySelectorAll('[data-example]')];
  const photo = document.getElementById('photo');
  const poster = document.getElementById('poster');
  const video = document.getElementById('rotation');
  const motion = document.getElementById('motion');
  const caption = document.getElementById('gallery-caption');
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  const player = video.parentElement;
  const autoExamples = document.getElementById('auto-examples');
  const datasetOrder = datasetButtons.map(button => button.dataset.dataset);
  let selectedDataset = datasetOrder[0];
  let selected = datasets[selectedDataset].examples[0][0];
  const lastExample = new Map([[selectedDataset, selected]]);
  let galleryVisible = !('IntersectionObserver' in window);
  let tourTimer;
  let rotationWanted = !reduced.matches;
  let usingGif = false;
  let selectionRequest = 0;
  let motionRequest = 0;

  const media = (key, suffix) => 'assets/turntables/' + key + '-' + suffix;
  function motionLabel() {
    const label = rotationWanted ? 'Pause rotation' : 'Play rotation';
    motion.classList.toggle('stopped', !rotationWanted);
    motion.setAttribute('aria-label', label);
    document.getElementById('motion-label').textContent = label;
  }

  async function setPlayback() {
    const request = ++motionRequest;
    motionLabel();
    if (usingGif) {
      player.classList.remove('is-video');
      poster.src = media(selected, rotationWanted ? 'pair.gif' : 'poster.webp');
      return;
    }
    if (!rotationWanted) { video.pause(); return; }
    try {
      await video.play();
      if (request === motionRequest) player.classList.add('is-video');
    } catch (error) {
      if (request !== motionRequest || error.name === 'AbortError') return;
      if (error.name === 'NotSupportedError') {
        usingGif = true;
        setPlayback();
      } else {
        rotationWanted = false;
        motionLabel();
      }
    }
  }

  function loadMovie() {
    usingGif = !video.canPlayType('video/mp4');
    video.pause();
    player.classList.remove('is-video');
    if (!usingGif) {
      video.src = media(selected, 'pair.mp4');
      video.load();
    }
    setPlayback();
  }

  function tourActive() {
    return autoExamples.checked && galleryVisible && !document.hidden;
  }

  function scheduleTour() {
    clearTimeout(tourTimer);
    if (!tourActive()) return;
    // A turntable completes one revolution in 4.5 seconds.
    tourTimer = setTimeout(() => {
      if (!tourActive()) return;
      const dataset = datasetOrder[(datasetOrder.indexOf(selectedDataset) + 1) % datasetOrder.length];
      const examples = datasets[dataset].examples;
      const previous = examples.findIndex(([key]) => key === lastExample.get(dataset));
      choose(dataset, examples[(previous + 1) % examples.length][0], true);
    }, 6500);
  }

  function setTour(enabled) {
    autoExamples.checked = enabled;
    caption.parentElement.setAttribute('aria-live', enabled ? 'off' : 'polite');
    scheduleTour();
  }

  async function choose(dataset, key, automatic = false) {
    if (!automatic) setTour(false);
    const request = ++selectionRequest;
    const imageSrc = media(key, 'input.webp');
    const posterSrc = media(key, 'poster.webp');
    // Keep the preceding matched triplet on screen until both new stills are ready.
    try {
      await Promise.all((photo ? [imageSrc, posterSrc] : [posterSrc]).map((src) => {
        const preload = new Image();
        preload.src = src;
        return preload.decode();
      }));
    } catch {
      if (request === selectionRequest) {
        setTour(false);
        caption.textContent = 'This example could not be loaded.';
      }
      return;
    }
    if (request !== selectionRequest || (automatic && !tourActive())) return;
    selectedDataset = dataset;
    selected = key;
    lastExample.set(dataset, key);
    datasetButtons.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.dataset === dataset)));
    sampleButtons.forEach(b => {
      b.hidden = b.dataset.group !== dataset;
      b.setAttribute('aria-pressed', String(b.dataset.example === key));
    });
    const data = datasets[dataset];
    const label = data.examples.find(([id]) => id === key)[1];
    if (photo) {
      photo.src = imageSrc;
      photo.alt = label + ' input crop from ' + data.name;
    }
    poster.src = posterSrc;
    poster.alt = label + ' SMPL and STAR reconstructions viewed from the front';
    caption.textContent = data.caption;
    document.getElementById('frame-score').textContent = sampleButtons.find(b => b.dataset.example === key).dataset.score;
    loadMovie();
    scheduleTour();
  }

  datasetButtons.forEach(b => b.addEventListener('click', () => {
    const key = b.dataset.dataset;
    choose(key, lastExample.get(key) || datasets[key].examples[0][0]);
  }));
  sampleButtons.forEach(b => b.addEventListener('click', () => choose(b.dataset.group, b.dataset.example)));
  document.querySelectorAll('[data-show-example]').forEach(a => a.addEventListener('click', () => {
    choose(a.dataset.showDataset, a.dataset.showExample);
    datasetButtons.find(b => b.dataset.dataset === a.dataset.showDataset).focus({preventScroll:true});
  }));
  motion.addEventListener('click', () => {
    rotationWanted = !rotationWanted;
    if (!rotationWanted) setTour(false);
    setPlayback();
  });
  autoExamples.addEventListener('change', () => setTour(autoExamples.checked));
  document.addEventListener('visibilitychange', scheduleTour);
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(([entry]) => {
      galleryVisible = entry.isIntersecting && entry.intersectionRatio >= 0.25;
      scheduleTour();
    }, {threshold: [0, 0.25]}).observe(player);
  }
  reduced.addEventListener('change', (event) => {
    rotationWanted = !event.matches;
    if (event.matches) setTour(false);
    setPlayback();
  });
  video.addEventListener('error', () => {
    if (!video.error) return;
    usingGif = true;
    setPlayback();
  });
  setTour(!reduced.matches);
  loadMovie();

  document.querySelectorAll('.hbw-card').forEach(card => {
    const movie = card.querySelector('video');
    const button = card.querySelector('button');
    const title = card.querySelector('h3').textContent;
    if (!movie.canPlayType('video/mp4')) return;
    movie.controls = false;
    button.hidden = false;
    function updateControl() {
      const label = movie.paused ? 'Rotate' : 'Pause';
      button.querySelector('.motion-label').textContent = label;
      button.setAttribute('aria-label', label + ' ' + title);
      button.classList.toggle('stopped', movie.paused);
    }
    movie.addEventListener('play', updateControl);
    movie.addEventListener('pause', updateControl);
    button.addEventListener('click', async () => {
      if (!movie.paused) { movie.pause(); return; }
      try { await movie.play(); }
      catch { movie.controls = true; button.hidden = true; }
    });
  });
})();
