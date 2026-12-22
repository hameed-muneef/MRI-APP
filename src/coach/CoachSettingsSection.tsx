import {BellOff, CalendarDays, Sparkles} from 'lucide-react';
import {localGoalDate} from '../goal-plan';
import {hijriDate, type HijriOffsetDays} from '../hijri';
import {useLocale} from '../i18n/locale';
import {COACH_MESSAGES as M} from './messages';
import {
  resolveCoachPreferences,
  resolveHijriOffset,
  setHijriOffset,
  setSuggestionsEnabled,
  suggestionsEnabled,
  updateCoachPreferences,
  type CoachPreferences,
  type CoachSettings,
} from './types';
import './coach-hub.css';

const HIJRI_OFFSETS: readonly HijriOffsetDays[] = [-2, -1, 0, 1, 2];
const QUIET_START_OPTIONS = ['20:00', '21:00', '22:00', '23:00', '00:00'];
const QUIET_END_OPTIONS = ['04:00', '05:00', '06:00', '07:00', '08:00'];

/** Settings panel for the Smart Coach: master switch, category preferences, quiet hours & Hijri moon-sighting offset. */
export default function CoachSettingsSection({
  coachSettings,
  onCoachSettings,
}: {
  coachSettings?: CoachSettings;
  onCoachSettings: (settings: CoachSettings) => void;
}) {
  const locale = useLocale();
  const isEn = locale === 'en';
  const on = suggestionsEnabled(coachSettings);
  const prefs = resolveCoachPreferences(coachSettings);
  const hijriOffset = resolveHijriOffset(coachSettings);
  const previewHijri = hijriDate(new Date(), locale, hijriOffset);

  const togglePref = (key: keyof CoachPreferences, value: boolean) => {
    onCoachSettings(updateCoachPreferences(coachSettings, {[key]: value}));
  };

  const categoryRows: Array<{
    key: keyof CoachPreferences;
    labelAr: string;
    labelEn: string;
    checked: boolean;
  }> = [
    {
      key: 'morningPlanning',
      labelAr: 'تذكير إعداد خطة اليوم صباحًا',
      labelEn: 'Morning daily planning reminder',
      checked: prefs.morningPlanning,
    },
    {
      key: 'eveningClosure',
      labelAr: 'إغلاق اليوم والمحاسبة وحماية السلسلة',
      labelEn: 'Evening reflection, streak guard & tomorrow prep',
      checked: prefs.eveningClosure,
    },
    {
      key: 'taskReminders',
      labelAr: 'تنبيه المهام المؤجّلة والأهداف الخاملة',
      labelEn: 'Overdue tasks & neglected goals',
      checked: prefs.taskReminders,
    },
    {
      key: 'worshipReminders',
      labelAr: 'متابعة الأوراد والقرآن ووقت الذروة',
      labelEn: 'Quran, Wirds & peak focus window',
      checked: prefs.worshipReminders,
    },
    {
      key: 'sunnahFasting',
      labelAr: 'صيام السنّة (الإثنين والخميس والأيام البيض)',
      labelEn: 'Sunnah fasting (Mon/Thu & White Days)',
      checked: prefs.sunnahFasting,
    },
    {
      key: 'majorSeasons',
      labelAr: 'المواسم الفاضلة (رمضان، عشر ذي الحجة، عرفة، عاشوراء، شوال، الجمعة)',
      labelEn: 'Major worship seasons (Ramadan, Dhul-Hijjah, Arafah, Ashura, Shawwal, Friday)',
      checked: prefs.majorSeasons,
    },
    {
      key: 'dailyWisdom',
      labelAr: 'عرض «حكمة اليوم» من أقوال الصالحين',
      labelEn: 'Show Daily Wisdom quotes inside the coach',
      checked: prefs.dailyWisdom,
    },
    {
      key: 'wisdomPopupOnLaunch',
      labelAr: 'إظهار نافذة «حكمة اليوم» المنبثقة عند فتح التطبيق',
      labelEn: 'Show Daily Wisdom popup when opening the app',
      checked: prefs.wisdomPopupOnLaunch,
    },
  ];

  return (
    <section className="panel" aria-label={isEn ? 'Smart Coach Settings' : M.settingsSuggestionsTitle.text({})}>
      <h3>
        <Sparkles size={18} aria-hidden="true" />{' '}
        {isEn ? 'Smart Coach Preferences' : 'إعدادات المدرّب الذكي'}
      </h3>
      <p className="muted">
        {isEn
          ? 'Calm, offline guidance built from your own tasks, Wirds, prayers, and blessed seasons — fully under your control.'
          : M.settingsSuggestionsAbout.text({})}
      </p>

      <label className="goal-coach-switch">
        <input
          type="checkbox"
          role="switch"
          aria-label={isEn ? 'Enable Smart Coach' : M.settingsSuggestionsTitle.text({})}
          checked={on}
          onChange={(e) =>
            onCoachSettings(setSuggestionsEnabled(coachSettings, e.target.checked, localGoalDate(new Date())))
          }
        />
        <span>
          {on
            ? (isEn ? 'Smart Coach is active' : M.settingsSuggestionsOn.text({}))
            : (isEn ? 'Smart Coach is paused' : M.settingsSuggestionsOff.text({}))}
        </span>
      </label>

      {on && (
        <>
          <div className="sc-settings-group">
            <h4 className="sc-settings-heading">
              <span>{isEn ? 'Guidance Topics' : 'مجالات الإرشاد والتذكير'}</span>
            </h4>
            <div className="sc-settings-grid">
              {categoryRows.map((row) => (
                <label className="goal-coach-switch" key={row.key}>
                  <input
                    type="checkbox"
                    role="switch"
                    checked={row.checked}
                    onChange={(e) => togglePref(row.key, e.target.checked)}
                  />
                  <span>{isEn ? row.labelEn : row.labelAr}</span>
                </label>
              ))}
            </div>
            {prefs.dailyWisdom && prefs.wisdomPopupOnLaunch && (
              <div className="sc-settings-row">
                <span>{isEn ? 'Wisdom popup auto-close time' : 'مدة إغلاق نافذة الحكمة تلقائيًا'}</span>
                <select
                  className="sc-settings-select"
                  aria-label={isEn ? 'Wisdom popup auto-close time' : 'مدة إغلاق نافذة الحكمة تلقائيًا'}
                  value={prefs.wisdomPopupDurationSec}
                  onChange={(e) =>
                    onCoachSettings(
                      updateCoachPreferences(coachSettings, {wisdomPopupDurationSec: Number(e.target.value)}),
                    )
                  }
                >
                  <option value={30}>{isEn ? '30 seconds' : '30 ثانية'}</option>
                  <option value={60}>{isEn ? '1 minute (Default)' : 'دقيقة واحدة (افتراضي)'}</option>
                  <option value={120}>{isEn ? '2 minutes' : 'دقيقتان'}</option>
                </select>
              </div>
            )}
          </div>

          <div className="sc-settings-group">
            <h4 className="sc-settings-heading">
              <BellOff size={15} aria-hidden="true" />
              <span>{isEn ? 'Quiet & Non-Intrusive Policy' : 'سياسة الهدوء وعدم الإزعاج'}</span>
            </h4>
            <div className="sc-settings-row">
              <span>{isEn ? 'Max coach alerts per day' : 'الحد الأقصى لتنبيهات المدرّب يوميًا'}</span>
              <select
                className="sc-settings-select"
                aria-label={isEn ? 'Max coach alerts per day' : 'الحد الأقصى لتنبيهات المدرّب يوميًا'}
                value={prefs.maxDailyNotifications}
                onChange={(e) =>
                  onCoachSettings(
                    updateCoachPreferences(coachSettings, {maxDailyNotifications: Number(e.target.value)}),
                  )
                }
              >
                <option value={0}>{isEn ? '0 (In-app only)' : '0 (داخل التطبيق فقط)'}</option>
                <option value={1}>{isEn ? '1 per day' : 'تنبيه واحد يوميًا'}</option>
                <option value={2}>{isEn ? '2 per day (Recommended)' : 'تنبيهان يوميًا (موصى به)'}</option>
                <option value={3}>{isEn ? '3 per day' : '3 تنبيهات يوميًا'}</option>
              </select>
            </div>

            <label className="goal-coach-switch">
              <input
                type="checkbox"
                role="switch"
                checked={prefs.quietHoursEnabled}
                onChange={(e) => togglePref('quietHoursEnabled', e.target.checked)}
              />
              <span>{isEn ? 'Respect quiet hours at night' : 'احترام ساعات الهدوء ليلًا'}</span>
            </label>

            {prefs.quietHoursEnabled && (
              <div className="sc-settings-row">
                <label className="sc-settings-row">
                  <span>{isEn ? 'From' : 'من'}</span>
                  <select
                    className="sc-settings-select"
                    aria-label={isEn ? 'Quiet hours start' : 'بداية ساعات الهدوء'}
                    value={prefs.quietStart}
                    onChange={(e) =>
                      onCoachSettings(updateCoachPreferences(coachSettings, {quietStart: e.target.value}))
                    }
                  >
                    {QUIET_START_OPTIONS.map((t) => (
                      <option key={t} value={t}>{t}</option>
                    ))}
                  </select>
                </label>
                <label className="sc-settings-row">
                  <span>{isEn ? 'To' : 'إلى'}</span>
                  <select
                    className="sc-settings-select"
                    aria-label={isEn ? 'Quiet hours end' : 'نهاية ساعات الهدوء'}
                    value={prefs.quietEnd}
                    onChange={(e) =>
                      onCoachSettings(updateCoachPreferences(coachSettings, {quietEnd: e.target.value}))
                    }
                  >
                    {QUIET_END_OPTIONS.map((t) => (
                      <option key={t} value={t}>{t}</option>
                    ))}
                  </select>
                </label>
              </div>
            )}
            <p className="muted">
              {isEn
                ? 'Daily Wisdom stays calm inside the app and does not send push notifications by default.'
                : '«حكمة اليوم» تظهر بهدوء داخل التطبيق ولا ترسل إشعارات مزعجة افتراضيًا.'}
            </p>
          </div>

          <div className="sc-settings-group">
            <h4 className="sc-settings-heading">
              <CalendarDays size={15} aria-hidden="true" />
              <span>{isEn ? 'Hijri Date Adjustment (Moon Sighting)' : 'تعديل التاريخ الهجري (رؤية الهلال)'}</span>
            </h4>
            <p className="muted">
              {isEn
                ? 'Umm al-Qura calculation may differ by a day depending on local moon sighting. Adjust here to keep fasting & season prompts accurate for your country.'
                : 'يعتمد التطبيق تقويم أم القرى وقد يختلف يومًا حسب رؤية الهلال في بلدك. عدّل الفرق هنا لتتوافق تذكيرات الصيام والمواسم مع بلدك.'}
            </p>
            <div className="sc-offset-strip" dir="ltr" role="group" aria-label={isEn ? 'Hijri day offset' : 'فرق الأيام الهجري'}>
              {HIJRI_OFFSETS.map((val) => (
                <button
                  key={val}
                  type="button"
                  className={`sc-offset-btn${hijriOffset === val ? ' is-active' : ''}`}
                  aria-pressed={hijriOffset === val}
                  onClick={() => onCoachSettings(setHijriOffset(coachSettings, val))}
                >
                  {val > 0 ? `+${val}` : String(val)}
                </button>
              ))}
            </div>
            {previewHijri && (
              <p className="sc-offset-preview">
                {isEn ? `Today (adjusted): ${previewHijri}` : `تاريخ اليوم بعد التعديل: ${previewHijri}`}
              </p>
            )}
          </div>
        </>
      )}
    </section>
  );
}
