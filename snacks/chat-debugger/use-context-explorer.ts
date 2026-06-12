/**
 * Open/close/minimize state + Cmd+Shift+E keybind for the debugger panel.
 *
 * Initial state honors a `?explorer=1` query param so devs can bookmark a
 * URL that lands with the panel already open.
 *
 * Zero coupling to the host's chat content — just a boolean + a keybind.
 */

import { useCallback, useEffect, useState } from 'react';

export interface UseContextExplorerReturn {
  isOpen: boolean;
  isMinimized: boolean;
  open: () => void;
  close: () => void;
  toggle: () => void;
  minimize: () => void;
  restore: () => void;
}

export function useContextExplorer(): UseContextExplorerReturn {
  const [isOpen, setIsOpen] = useState<boolean>(() => readInitialFromUrl());
  const [isMinimized, setIsMinimized] = useState<boolean>(false);

  const open = useCallback(() => setIsOpen(true), []);
  const close = useCallback(() => setIsOpen(false), []);
  const toggle = useCallback(() => setIsOpen((v) => !v), []);
  const minimize = useCallback(() => setIsMinimized(true), []);
  const restore = useCallback(() => setIsMinimized(false), []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // Cmd+Shift+E on Mac, Ctrl+Shift+E elsewhere. Use `code` to avoid
      // shift-layout surprises ('E' vs 'e').
      if (e.shiftKey && (e.metaKey || e.ctrlKey) && e.code === 'KeyE') {
        e.preventDefault();
        setIsOpen((v) => !v);
        // Re-opening from closed always comes back to full size.
        setIsMinimized(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return { isOpen, isMinimized, open, close, toggle, minimize, restore };
}

function readInitialFromUrl(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return new URLSearchParams(window.location.search).get('explorer') === '1';
  } catch {
    return false;
  }
}
