// نغمة تذكير خارجية: اختيار ملف صوتي من جهاز المستخدم (للتنبيهات).
import {useEffect, useRef, useState} from 'react';
import {Play, Square, Bell, Trash2} from 'lucide-react';
import {saveCustomSound, loadCustomSound, deleteCustomSound, customSoundUrl} from '../sounds/custom-store';
import {setCustomAlarmUrl} from '../notifications/sound-selection';
import {useLocale} from '../i18n/locale';

export default function AlarmTonePlayer({notify}: {notify: (text: string) => void}) {
  const isEn = useLocale() === 'en';
  const [external, setExternal] = useState<{name: string; url: string} | null>(null);
  const [playing, setPlaying] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const pickerRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    (async () => {
      const rec = await loadCustomSound('alarm');
      if (rec) {
        const url = customSoundUrl(rec);
        setExternal({name: rec.name, url});
        setCustomAlarmUrl(url);
      } else {
        setExternal(null);
        setCustomAlarmUrl(undefined);
      }
    })();
  }, []);

  useEffect(() => () => { audioRef.current?.pause(); audioRef.current = null; }, []);

  const toggle = () => {
    if (playing) {
      audioRef.current?.pause();
      audioRef.current = null;
      setPlaying(false);
      return;
    }
    if (!external?.url) {
      notify(isEn ? 'Choose a tone file first.' : 'اختر ملف نغمة أولًا.');
      return;
    }
    const audio = new Audio(external.url);
    audioRef.current = audio;
    setPlaying(true);
    audio.addEventListener('ended', () => { setPlaying(false); audioRef.current = null; }, {once: true});
    audio.addEventListener('error', () => { setPlaying(false); audioRef.current = null; notify(isEn ? 'Could not play tone.' : 'تعذر تشغيل النغمة.'); }, {once: true});
    audio.play().catch(() => { setPlaying(false); audioRef.current = null; notify(isEn ? 'Could not play tone.' : 'تعذر تشغيل النغمة.'); });
  };

  const onFile = async (file: File | null) => {
    if (!file) return;
    try {
      await saveCustomSound('alarm', file);
      const rec = await loadCustomSound('alarm');
      if (rec) {
        setExternal({name: rec.name, url: customSoundUrl(rec)});
        setCustomAlarmUrl(customSoundUrl(rec));
        notify(isEn ? 'Reminder tone saved.' : 'تم حفظ نغمة التذكير.');
      }
    } catch {
      notify(isEn ? 'Could not save file.' : 'تعذر حفظ الملف.');
    }
  };

  const remove = async () => {
    await deleteCustomSound('alarm');
    setExternal(null);
    setCustomAlarmUrl(undefined);
    notify(isEn ? 'Reminder tone deleted.' : 'تم حذف نغمة التذكير.');
  };

  return (
    <section className="panel adhan-player">
      <h3><Bell size={18}/> {isEn ? 'Custom Alarm Tone' : 'نغمة التذكير (Alarm)'}</h3>
      <p className="muted">{isEn ? 'Supported formats: MP3/OGG/WAV.' : 'الصيغ المدعومة: MP3/OGG/WAV.'}</p>
      <div className="adhan-row">
        {external ? (
          <>
            <span className="muted small alarm-file-name">{external.name}</span>
            <button type="button" className={playing ? 'soft-btn selected' : 'primary'} onClick={toggle} aria-pressed={playing}>
              {playing ? <Square size={16}/> : <Play size={16}/>} {playing ? (isEn ? 'Stop' : 'إيقاف') : (isEn ? 'Play' : 'تشغيل')}
            </button>
            <button type="button" className="soft-btn" onClick={remove} aria-label={isEn ? 'Delete tone' : 'حذف النغمة'}>
              <Trash2 size={15}/> {isEn ? 'Delete' : 'حذف'}
            </button>
          </>
        ) : (
          <label className="adhan-file-label adhan-file-grow">
            {isEn ? 'Choose an audio file (MP3/OGG/WAV)' : 'اختر ملف صوتي (MP3/OGG/WAV)'}
            <input ref={pickerRef} type="file" accept="audio/*" onChange={event => void onFile(event.target.files?.[0] ?? null)} />
          </label>
        )}
      </div>
    </section>
  );
}
