import { t } from '../strings.ts';
import { useCopy } from './useCopy.ts';

export default function CopyCommand({ label, command }: { label: string; command: string }) {
  const { copied, copy } = useCopy();
  return (
    <div className="command">
      <span className="muted">{label}</span>
      <div className="command-line">
        <code>{command}</code>
        <button type="button" className="button primary" aria-label={t.copy.label(label)} onClick={() => copy('command', command)}>
          {copied ? t.copy.copied : t.copy.copy}
        </button>
      </div>
      <span className="sr-only" role="status">{copied && t.copy.commandCopied}</span>
    </div>
  );
}
