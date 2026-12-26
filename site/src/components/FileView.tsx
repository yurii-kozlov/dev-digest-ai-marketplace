import { type ReactNode, useState } from 'react';

/** Switches between two views that Astro has already rendered. Without JavaScript, the rendered one stays. */
export default function FileView({ rendered, raw }: { rendered?: ReactNode; raw?: ReactNode }) {
  const [showRaw, setShowRaw] = useState(false);
  return (
    <>
      <div className="tabs" role="group" aria-label="File view">
        <button type="button" className="button" aria-pressed={!showRaw} onClick={() => setShowRaw(false)}>Rendered</button>
        <button type="button" className="button" aria-pressed={showRaw} onClick={() => setShowRaw(true)}>Raw</button>
      </div>
      <div hidden={showRaw}>{rendered}</div>
      <div hidden={!showRaw}>{raw}</div>
    </>
  );
}
