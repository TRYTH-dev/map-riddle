(function () {
  'use strict';

  let loading, gl;
  let fallback = false;

  function loadMapLibre() {
    if (window.maplibregl) return Promise.resolve();
    if (!loading) {
      loading = new Promise((resolve, reject) => {
        const css = 'https://unpkg.com/maplibre-gl@5.6.2/dist/maplibre-gl.css';
        if (!document.querySelector('link[href="' + css + '"]')) {
          const link = document.createElement('link');
          link.rel = 'stylesheet';
          link.href = css;
          document.head.appendChild(link);
        }
        const script = document.createElement('script');
        script.src = 'https://unpkg.com/maplibre-gl@5.6.2/dist/maplibre-gl.js';
        script.onload = resolve;
        script.onerror = reject;
        document.head.appendChild(script);
      }).catch(error => {
        loading = null;
        throw error;
      });
    }
    return loading;
  }

  async function mount(map) {
    const styles = window.KankoreCustomStyle;
    let container, unsubscribe, timeout;
    let animating = false;
    const attribution = '© OpenMapTiles © OpenStreetMap contributors';

    function camera() {
      const { lng, lat } = map.getCenter();
      return { center: [lng, lat], zoom: map.getZoom() - 1 };
    }

    function sync(event) {
      if (event.type === 'resize') gl.resize();
      if (!animating) gl.jumpTo(camera());
    }

    function animate(event) {
      animating = true;
      const scale = map.getZoomScale(event.zoom);
      const offset = map.getSize().divideBy(2)
        .subtract(map.latLngToContainerPoint(event.center)).multiplyBy(scale);
      container.style.transition = 'transform 250ms cubic-bezier(0,0,0.25,1)';
      container.style.transform = 'translate(' + offset.x + 'px,' + offset.y + 'px) scale(' + scale + ')';
    }

    function finish() {
      animating = false;
      container.style.transition = '';
      container.style.transform = '';
      gl.jumpTo(camera());
    }

    const events = { move: sync, zoom: sync, resize: sync, zoomanim: animate, zoomend: finish };

    function useRaster() {
      if (fallback) return;
      fallback = true;
      clearTimeout(timeout);
      map.off(events);
      unsubscribe?.();
      gl?.remove();
      gl = null;
      container?.remove();
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap 貢献者</a>'
      }).addTo(map);
    }

    try {
      if (!await styles?.ready()) return useRaster();
      timeout = setTimeout(useRaster, 20000);
      await loadMapLibre();
      if (fallback) return;
      container = document.createElement('div');
      container.style.cssText = 'position:absolute;inset:0;pointer-events:none;z-index:100';
      map.getContainer().appendChild(container);
      gl = new window.maplibregl.Map({
        container, interactive: false, attributionControl: false,
        style: styles.getGradedStyle(), ...camera(),
        bearing: 0, pitch: 0, fadeDuration: 0
      });
      map.on(events);
      gl.once('load', () => {
        clearTimeout(timeout);
        map.attributionControl.addAttribution(attribution);
      });
      unsubscribe = styles.onBlendChange(() => gl.setStyle(styles.getGradedStyle()));
    } catch {
      useRaster();
    }
  }

  window.KankoreBaseMap = {
    mount: map => map.whenReady(() => mount(map)),
    loadMapLibre,
    getGLMap: () => gl || null,
    isFallback: () => fallback
  };
})();
