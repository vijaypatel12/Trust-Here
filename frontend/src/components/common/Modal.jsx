import { useEffect, useRef } from 'react';
import { X } from 'lucide-react';

/**
 * Modal dialog shell: dimmed backdrop, centered panel, dialog semantics,
 * Escape / backdrop-click dismissal, and focus hand-off (focus moves into the
 * dialog on open and returns to the previously focused element on close).
 *
 * @param {object} props
 * @param {() => void} props.onClose - Called when the user dismisses the dialog.
 * @param {string} props.label - Accessible name announced for the dialog.
 * @param {string} [props.className] - Sizing/padding/overflow classes for the panel.
 * @param {import('react').ReactNode} props.children - Dialog content.
 */
export default function Modal({ onClose, label, className = '', children }) {
  const panelRef = useRef(null);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    const previouslyFocused = document.activeElement;
    panelRef.current?.focus();

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') onCloseRef.current?.();
    };
    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      if (previouslyFocused instanceof HTMLElement) previouslyFocused.focus();
    };
  }, []);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-navy-950/50 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={label}
        tabIndex={-1}
        className={`w-full rounded-2xl border border-gray-200 bg-white shadow-elevated outline-none ${className}`}
        onClick={(e) => e.stopPropagation()}
      >
        {children}
      </div>
    </div>
  );
}

/**
 * Icon-only close button for a Modal header.
 *
 * @param {object} props
 * @param {() => void} props.onClick - Called when the button is activated.
 * @param {string} [props.label='Close dialog'] - Accessible name.
 * @param {string} [props.className] - Classes replacing the default padding/hover styling.
 */
function ModalCloseButton({
  onClick,
  label = 'Close dialog',
  className = 'rounded-lg p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-600',
}) {
  return (
    <button type="button" onClick={onClick} aria-label={label} className={className}>
      <X className="h-5 w-5" aria-hidden="true" />
    </button>
  );
}

Modal.CloseButton = ModalCloseButton;
