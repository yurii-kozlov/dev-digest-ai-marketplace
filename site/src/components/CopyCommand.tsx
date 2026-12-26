import { useCopy } from './useCopy.ts';

export default function CopyCommand({ label, command }: { label: string; command: string }) {
  const { copied, copy } = useCopy();
  return (
    <div className="command">
      <span className="muted">{label}</span>
      <div className="command-line">
        <code>{command}</code>
        <button type="button" className="button primary" aria-label={`Copy: ${label}`} onClick={() => copy('command', command)}>
          {copied ? 'Copied' : 'Copy'}
        </button>
      </div>
      <span className="sr-only" role="status">{copied && 'Command copied'}</span>
    </div>
  );
}
