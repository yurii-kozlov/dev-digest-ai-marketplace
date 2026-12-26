import { type ReactNode, useState } from 'react';
import { t } from '../strings.ts';

/** Switches between two views that Astro has already rendered. Without JavaScript, the rendered one stays. */
export default function FileView({ rendered, raw }: { rendered?: ReactNode; raw?: ReactNode }) {
  const [showRaw, setShowRaw] = useState(false);
  return (
    <>
      <div className="tabs" role="group" aria-label={t.page.fileView}>
        <button type="button" className="button" aria-pressed={!showRaw} onClick={() => setShowRaw(false)}>{t.page.rendered}</button>
        <button type="button" className="button" aria-pressed={showRaw} onClick={() => setShowRaw(true)}>{t.page.raw}</button>
      </div>
      <div hidden={showRaw}>{rendered}</div>
      <div hidden={!showRaw}>{raw}</div>
    </>
  );
}
