import {useEffect} from 'react';
import {CheckCircle2, ChevronLeft, ChevronRight, SlidersHorizontal, Users, X} from 'lucide-react';
import type {Reciter, ReciterMoshaf} from '../../quran/audio';
import {toLatinDigits} from '../../lib/ui-numbers';

interface ListenSettingsSheetProps {
  open: boolean;
  isEn: boolean;
  reciterId: number;
  moshafId: number;
  currentReciter?: Reciter;
  currentMoshaf?: ReciterMoshaf;
  selectOptionsReciters: Reciter[];
  totalRecitersCount: number;
  playScope: 'surah' | 'fromHere' | 'all';
  offlineHere: boolean;
  onChangeReciter: (reciterId: number) => void;
  onChangeMoshaf: (moshafId: number) => void;
  onChangeScope: (scope: 'surah' | 'fromHere' | 'all') => void;
  onOpenRecitersLibrary: () => void;
  onClose: () => void;
}

export default function ListenSettingsSheet({
  open,
  isEn,
  reciterId,
  moshafId,
  currentReciter,
  currentMoshaf,
  selectOptionsReciters,
  totalRecitersCount,
  playScope,
  offlineHere,
  onChangeReciter,
  onChangeMoshaf,
  onChangeScope,
  onOpenRecitersLibrary,
  onClose,
}: ListenSettingsSheetProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const ForwardChev = isEn ? ChevronRight : ChevronLeft;

  return (
    <div className="mf-sheet-backdrop" onClick={onClose}>
      <div
        className="mf-listen-sheet"
        role="dialog"
        aria-modal="true"
        aria-label={isEn ? 'Recitation settings' : 'إعدادات التلاوة'}
        onClick={event => event.stopPropagation()}
      >
        <div className="mf-drag-handle" aria-hidden="true"/>

        <div className="mf-sleep-head">
          <div className="mf-sleep-title-group">
            <span className="mf-listen-head-icon" aria-hidden="true">
              <SlidersHorizontal size={18}/>
            </span>
            <div>
              <h3>{isEn ? 'Recitation Settings' : 'إعدادات التلاوة'}</h3>
              <p className="mf-sleep-subtitle">
                {isEn
                  ? 'Choose reciter, narration, playback scope, and offline downloads'
                  : 'اختر القارئ والرواية ونطاق التشغيل والتحميل دون إنترنت'}
              </p>
            </div>
          </div>
          <button
            type="button"
            className="mf-sleep-close"
            onClick={onClose}
            aria-label={isEn ? 'Close' : 'إغلاق'}
          >
            <X size={18} aria-hidden="true"/>
          </button>
        </div>

        <div className="mf-listen-fields">
          <div className="mf-listen-field">
            <label htmlFor="mf-reciter">{isEn ? 'Reciter' : 'القارئ'}</label>
            <div className="mf-listen-select">
              <select
                id="mf-reciter"
                value={reciterId}
                aria-label={isEn ? 'Reciter' : 'القارئ'}
                onChange={event => onChangeReciter(Number(event.target.value))}
              >
                {selectOptionsReciters.map(r => (
                  <option key={r.id} value={r.id}>{r.name}</option>
                ))}
              </select>
            </div>
          </div>

          {currentReciter && currentReciter.moshaf.length > 1 && (
            <div className="mf-listen-field">
              <label htmlFor="mf-moshaf">{isEn ? 'Narration' : 'الرواية'}</label>
              <div className="mf-listen-select">
                <select
                  id="mf-moshaf"
                  value={currentMoshaf?.id ?? moshafId}
                  aria-label={isEn ? 'Narration' : 'الرواية'}
                  onChange={event => onChangeMoshaf(Number(event.target.value))}
                >
                  {currentReciter.moshaf.map(m => (
                    <option key={m.id} value={m.id}>{m.name}</option>
                  ))}
                </select>
              </div>
            </div>
          )}

          <div className="mf-listen-field">
            <label>{isEn ? 'Playback Scope' : 'نطاق التشغيل'}</label>
            <div className="mf-listen-seg" role="group" aria-label={isEn ? 'Playback scope' : 'نطاق التشغيل'}>
              <button
                type="button"
                aria-pressed={playScope === 'surah'}
                className={playScope === 'surah' ? 'on' : ''}
                onClick={() => onChangeScope('surah')}
              >
                {isEn ? 'This Surah' : 'هذه السورة'}
              </button>
              <button
                type="button"
                aria-pressed={playScope === 'fromHere'}
                className={playScope === 'fromHere' ? 'on' : ''}
                onClick={() => onChangeScope('fromHere')}
              >
                {isEn ? 'From Here' : 'من هنا'}
              </button>
              <button
                type="button"
                aria-pressed={playScope === 'all'}
                className={playScope === 'all' ? 'on' : ''}
                onClick={() => onChangeScope('all')}
              >
                {isEn ? 'Full Mushaf' : 'المصحف كاملًا'}
              </button>
            </div>
          </div>
        </div>

        {offlineHere && (
          <p className="mf-listen-offline-note">
            <CheckCircle2 size={14} aria-hidden="true"/>
            <span>{isEn ? 'This Surah is ready offline' : 'هذه السورة متاحة للاستماع دون إنترنت'}</span>
          </p>
        )}

        <div className="mf-listen-footer">
          <button
            type="button"
            className="mf-listen-library-btn"
            onClick={() => {
              onClose();
              onOpenRecitersLibrary();
            }}
          >
            <span className="mf-listen-library-main">
              <Users size={16} aria-hidden="true"/>
              <span>
                {isEn
                  ? `Reciters & Downloads (${totalRecitersCount || 244}+)`
                  : `مكتبة القراء والتحميل (${toLatinDigits(totalRecitersCount || 244)}+)`}
              </span>
            </span>
            <ForwardChev size={17} aria-hidden="true"/>
          </button>
        </div>
      </div>
    </div>
  );
}
