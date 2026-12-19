import { Fragment } from "react";

/**
 * Renders a heading's text as masked words so it can rise into place word by word.
 * Plain server markup: the full text is always in the DOM (screen readers, search, no-JS),
 * and without motion the words simply sit in place.
 */
export function RevealWords({ text, start = 0 }: { text: string; start?: number }) {
  const words = text.split(" ");
  return (
    <>
      {words.map((w, i) => (
        <Fragment key={i}>
          <span className="rw">
            <span className="rw-i" style={{ "--i": start + i } as React.CSSProperties}>
              {w}
            </span>
          </span>
          {i < words.length - 1 ? " " : null}
        </Fragment>
      ))}
    </>
  );
}
