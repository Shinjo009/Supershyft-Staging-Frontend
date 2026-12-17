import React, { useEffect, useRef, useState } from 'react';
import micSrc from '../../images/cura/mic.svg';

// Resting height and timing of each bar, from the orb outwards. Uneven on purpose, so it never looks like a loop.
const BARS = [
  [0.9, 0.82], [0.5, 1.04], [0.72, 0.9], [0.42, 1.16], [0.6, 0.78],
  [0.34, 1.1], [0.5, 0.94], [0.28, 1.22], [0.36, 0.86], [0.2, 1.08],
];
const TALKING_MS = 700;

const Wave = ({ side }) => (
  <span className={`cura-listening__wave cura-listening__wave--${side}`} aria-hidden="true">
    {BARS.map(([peak, seconds]) => (
      <i key={peak + seconds} style={{ '--peak': peak, '--time': `${seconds}s` }} />
    ))}
  </span>
);

/**
 * Shown in place of the text box while the mic is on. The browser does not share how loud the voice
 * is, so the bars stay calm and grow each time new words arrive.
 */
const CuraListening = ({
  ready, words, note, canSend, onStop, onCancel,
}) => {
  const [talking, setTalking] = useState(false);
  const wordsRef = useRef(null);
  const firstRef = useRef(true);

  useEffect(() => {
    if (wordsRef.current) {
      wordsRef.current.scrollTop = wordsRef.current.scrollHeight;
    }
    if (firstRef.current) {
      firstRef.current = false;
      return undefined;
    }
    setTalking(true);
    const timer = setTimeout(() => setTalking(false), TALKING_MS);
    return () => clearTimeout(timer);
  }, [words]);

  return (
    <div
      className={[
        'cura-listening',
        ready ? 'is-ready' : '',
        talking ? 'is-talking' : '',
      ].filter(Boolean).join(' ')}
    >
      <p ref={wordsRef} className={`cura-listening__words${words ? '' : ' is-empty'}`} aria-live="polite">
        {words || (ready ? 'I’m listening…' : 'Starting the mic…')}
      </p>

      <div className="cura-listening__stage">
        <Wave side="left" />
        <button type="button" className="cura-listening__orb" aria-label="Stop listening" onClick={onStop}>
          <img src={micSrc} alt="" width={26} height={26} />
        </button>
        <Wave side="right" />
      </div>

      <div className="cura-listening__actions">
        <button type="button" onClick={onCancel}>Cancel</button>
        <span>Tap the mic to edit</span>
        <button type="submit" className="cura-listening__send" disabled={!canSend}>Send</button>
      </div>

      {note ? <p className="cura-listening__note">{note}</p> : null}
    </div>
  );
};

export default CuraListening;
