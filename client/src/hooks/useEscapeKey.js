import { useEffect, useRef } from 'react';

const escapeStack = [];
let isListenerAttached = false;

function handleGlobalKeyDown(event) {
  if (event.key !== 'Escape' || event.defaultPrevented || event.isComposing) {
    return;
  }

  const topEntry = escapeStack[escapeStack.length - 1];
  if (!topEntry) {
    return;
  }

  event.preventDefault();
  event.stopPropagation();
  topEntry.current();
}

function syncListener() {
  if (typeof window === 'undefined') {
    return;
  }

  if (escapeStack.length > 0 && !isListenerAttached) {
    window.addEventListener('keydown', handleGlobalKeyDown);
    isListenerAttached = true;
  } else if (escapeStack.length === 0 && isListenerAttached) {
    window.removeEventListener('keydown', handleGlobalKeyDown);
    isListenerAttached = false;
  }
}

/**
 * Registers an Escape key handler on a LIFO stack so only the topmost open modal or overlay closes.
 */
export default function useEscapeKey(onEscape, enabled = true) {
  const handlerRef = useRef(onEscape);
  handlerRef.current = onEscape;

  useEffect(() => {
    if (!enabled) {
      return undefined;
    }

    const entry = { current: () => handlerRef.current?.() };
    escapeStack.push(entry);
    syncListener();

    return () => {
      const index = escapeStack.indexOf(entry);
      if (index !== -1) {
        escapeStack.splice(index, 1);
      }
      syncListener();
    };
  }, [enabled]);
}
