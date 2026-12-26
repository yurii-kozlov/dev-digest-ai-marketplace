import { useEffect, useRef, useState } from 'react';
import { t } from '../strings.ts';

/** Copies text and remembers for two seconds which `key` was copied. */
export function useCopy() {
  const [copied, setCopied] = useState('');
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const copy = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      window.prompt(t.copy.prompt, text);
      return;
    }
    setCopied(key);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setCopied(''), 2000);
  };
  return { copied, copy };
}
