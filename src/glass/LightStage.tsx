import { useEffect, useRef } from 'react';
import { refreshWords, Stage } from '../engine/stage';
import { whenIdle } from '../engine/idle';

/**
 * Canvas behind the page. It starts after the words are on the screen, and takes over from the plain
 * CSS look once it can draw. If WebGL 2 is missing, CSS carries on (see `[data-gl='off']`).
 */
export function LightStage() {
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const root = document.documentElement;
    let stage: Stage | null = null;
    let live = true;
    const wait = whenIdle(() => {
      if (!canvas.current) return;
      stage = Stage.create(canvas.current, (works) => {
        root.dataset.gl = works ? 'on' : 'off';
        if (!works) root.toggleAttribute('data-lite', true);
      });
    });
    // Words are rasterised with the page's fonts, so redraw them once those arrive.
    document.fonts.ready.then(() => live && refreshWords());
    return () => {
      live = false;
      wait();
      stage?.destroy();
    };
  }, []);

  return <canvas ref={canvas} className="light-stage" aria-hidden="true" />;
}
