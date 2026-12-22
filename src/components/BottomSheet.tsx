import {useEffect, useRef, type ReactNode} from 'react';
import {createPortal} from 'react-dom';
import {X} from 'lucide-react';
import {useBackHandler} from '../navigation/useBackHandler';
import {useFocusTrap} from '../navigation/useFocusTrap';
import {useLocale} from '../i18n/locale';

export interface BottomSheetProps {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
}

export default function BottomSheet({open, title, onClose, children}: BottomSheetProps) {
  const isEn = useLocale() === 'en';
  useBackHandler(onClose, open);
  const dialog = useRef<HTMLDivElement>(null);
  useFocusTrap(dialog, open);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const content = (
    <div
      className="ux-sheet-backdrop"
      onClick={onClose}
      role="presentation"
    >
      <div
        ref={dialog}
        tabIndex={-1}
        className="ux-sheet"
        dir={isEn ? 'ltr' : 'rtl'}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={event => event.stopPropagation()}
      >
        <div className="ux-sheet-handle" aria-hidden="true" />
        <div className="ux-sheet-head">
          <h3>{title}</h3>
          <button
            type="button"
            className="ux-sheet-close"
            onClick={onClose}
            aria-label={isEn ? 'Close' : 'إغلاق'}
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>
        <div className="ux-sheet-body">{children}</div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' && document.body
    ? createPortal(content, document.body)
    : content;
}
