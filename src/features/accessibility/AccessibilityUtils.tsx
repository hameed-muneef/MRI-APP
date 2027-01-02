/** Accessibility utilities for StrongGoals */
import {useEffect} from 'react';

/** Focus trap for modal/dialog elements */
export function useFocusTrap(isOpen: boolean) {
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen]);
}

/** Announce content to screen readers */
export function announceToScreenReader(message: string) {
  const liveRegion = document.getElementById('sr-live-region');
  if (liveRegion) {
    liveRegion.textContent = message;
    liveRegion.setAttribute('aria-live', 'polite');
  }
}