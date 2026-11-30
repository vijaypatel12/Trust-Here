import { useCallback, useEffect, useRef, useState } from 'react';

/** Default time a transient message stays visible, in milliseconds. */
export const DEFAULT_MESSAGE_DURATION_MS = 3500;

/**
 * State for a transient message (toast) that clears itself after a delay.
 * Showing a new message restarts the timer, and the pending timer is
 * cancelled when the component unmounts.
 *
 * @param {number} [defaultDuration=DEFAULT_MESSAGE_DURATION_MS] - Visibility time in milliseconds.
 * @returns {[string, (text: string, duration?: number) => void, () => void]}
 *   The current message (empty string when hidden), a function that shows a
 *   message, and a function that hides it immediately.
 */
export default function useTimedMessage(defaultDuration = DEFAULT_MESSAGE_DURATION_MS) {
  const [message, setMessage] = useState('');
  const timerRef = useRef(null);

  useEffect(() => () => clearTimeout(timerRef.current), []);

  const clearMessage = useCallback(() => {
    clearTimeout(timerRef.current);
    setMessage('');
  }, []);

  const showMessage = useCallback(
    (text, duration = defaultDuration) => {
      clearTimeout(timerRef.current);
      setMessage(text);
      timerRef.current = setTimeout(() => setMessage(''), duration);
    },
    [defaultDuration],
  );

  return [message, showMessage, clearMessage];
}
