import { useLayoutEffect, type RefObject } from 'react';

/** Sizes a textarea to fit its text, and again whenever its width changes. */
export function useAutoGrow(ref: RefObject<HTMLTextAreaElement | null>, value: unknown) {
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const fit = () => {
      el.style.height = 'auto';
      el.style.height = `${el.scrollHeight}px`;
    };
    fit();
    let width = el.clientWidth;
    const observer = new ResizeObserver(() => {
      if (el.clientWidth === width) return;
      width = el.clientWidth;
      fit();
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [ref, value]);
}

/** A title is one line: pasted line breaks become spaces. */
export const oneLine = (s: string) => s.replace(/\s*[\r\n]+\s*/g, ' ');
