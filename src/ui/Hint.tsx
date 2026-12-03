/** Turns "Hold [A] or [D]" into words with the bracketed parts drawn as keys (or, for touch, as buttons). */
export function Hint({ text, touch }: { text: string; touch: boolean }) {
  return (
    <>
      {text.split(/(\[[^\]]+\])/).map((part, i) =>
        part.startsWith("[") ? touch ? <b key={i} className="cap">{part.slice(1, -1)}</b> : <kbd key={i}>{part.slice(1, -1)}</kbd> : part,
      )}
    </>
  );
}
