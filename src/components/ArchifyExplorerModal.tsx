import {useEffect, useState} from 'react';
import {ExternalLink, Layers, Network, Radar, X} from 'lucide-react';
import {useLocale} from '../i18n/locale';
import {useBackHandler} from '../navigation/useBackHandler';
import './archify-explorer.css';

export type ArchifyTab = 'architecture' | 'analysis';

export const OPEN_ARCHIFY_EVENT = 'rb:open-archify';

export function dispatchOpenArchify(tab: ArchifyTab = 'architecture') {
  window.dispatchEvent(new CustomEvent<ArchifyTab>(OPEN_ARCHIFY_EVENT, {detail: tab}));
}

type Props = {
  open: boolean;
  initialTab?: ArchifyTab;
  onClose: () => void;
};

const TAB_SRC: Record<ArchifyTab, string> = {
  architecture: '/archify/architecture.html',
  analysis: '/archify/analysis.html',
};

export default function ArchifyExplorerModal({open, initialTab = 'architecture', onClose}: Props) {
  const locale = useLocale();
  const isEn = locale === 'en';
  const [tab, setTab] = useState<ArchifyTab>(initialTab);
  const [loadedSrc, setLoadedSrc] = useState<string>('');

  useEffect(() => {
    if (open) setTab(initialTab);
  }, [open, initialTab]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  useBackHandler(onClose, open);

  if (!open) return null;

  const currentSrc = TAB_SRC[tab];
  const isLoading = loadedSrc !== currentSrc;

  return (
    <div
      className="archify-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={isEn ? 'Archify Project Architecture Explorer' : 'مستعرض معمارية المشروع (Archify)'}
      onClick={event => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="archify-modal-shell">
        <div className="archify-modal-header">
          <div className="archify-modal-brand">
            <span className="archify-modal-icon" aria-hidden="true">
              <Network size={18} />
            </span>
            <div className="archify-modal-title-wrap">
              <h2 className="archify-modal-title">
                {isEn ? 'Archify · Al-Rabbaniyyun Architecture' : 'Archify · معمارية مشروع الربانيون'}
              </h2>
              <span className="archify-modal-sub">
                {isEn
                  ? '324 TypeScript modules · Interactive diagram & dependency Atlas'
                  : '324 وحدة برمجية · مخطط تفاعلي وأطلس الاعتماديات وتحليل الكود'}
              </span>
            </div>
          </div>

          <div className="archify-modal-tabs" role="tablist" aria-label={isEn ? 'Archify views' : 'عروض Archify'}>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'architecture'}
              className={`archify-modal-tab${tab === 'architecture' ? ' is-active' : ''}`}
              onClick={() => setTab('architecture')}
            >
              <Layers size={15} aria-hidden="true" />
              <span>{isEn ? 'Architecture Diagram' : 'مخطط البنية'}</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'analysis'}
              className={`archify-modal-tab${tab === 'analysis' ? ' is-active' : ''}`}
              onClick={() => setTab('analysis')}
            >
              <Radar size={15} aria-hidden="true" />
              <span>{isEn ? 'Code Analysis & Atlas' : 'أطلس الكود والتحليل'}</span>
            </button>
          </div>

          <div className="archify-modal-actions">
            <a
              className="archify-modal-link"
              href={currentSrc}
              target="_blank"
              rel="noopener noreferrer"
              title={isEn ? 'Open in full tab' : 'فتح في تبويب مستقل'}
            >
              <ExternalLink size={14} aria-hidden="true" />
              <span>{isEn ? 'Full page' : 'صفحة كاملة'}</span>
            </a>
            <button
              type="button"
              className="archify-modal-close"
              onClick={onClose}
              aria-label={isEn ? 'Close' : 'إغلاق'}
              title={isEn ? 'Close' : 'إغلاق'}
            >
              <X size={18} aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="archify-modal-body">
          {isLoading && (
            <div className="archify-modal-loading" role="status">
              {tab === 'analysis'
                ? (isEn ? 'Loading Archify Code Analysis & Atlas…' : 'جارٍ تحميل أطلس الكود وتحليل Archify…')
                : (isEn ? 'Loading Archify Architecture Diagram…' : 'جارٍ تحميل مخطط Archify التفاعلي…')}
            </div>
          )}
          <iframe
            key={currentSrc}
            className="archify-modal-iframe"
            src={currentSrc}
            title={tab === 'analysis' ? 'Archify Code Analysis & Atlas' : 'Archify Architecture Diagram'}
            onLoad={() => setLoadedSrc(currentSrc)}
          />
        </div>
      </div>
    </div>
  );
}
