// مكتبة الأصوات المدمجة — نغمات مُولَّدة عبر Web Audio API بلا ملفات صوتية،
// فلا تُقيَّد بأي حقوق ملكية. تسجيلات الأذان الملائمة للترخيص تُرفع من المستخدم
// نفسه أو تُضاف لاحقًا بعد اعتماد مصدر مرخَّص ضمن مكتبة السحابة.

import {noteNotifFailure} from './diagnostics';

export type SoundOption = {
  id: string;
  title: string;
  /** English display label for the English UI. */
  titleEn?: string;
  kind: 'system' | 'tone' | 'adhan' | 'silent' | 'custom';
  /** عنوان URL للصوت المخصص أو تسجيل؛ فارغ للنغمات المولّدة محليًا */
  url?: string;
  description?: string;
  descriptionEn?: string;
};

export const BUILTIN_SOUNDS: SoundOption[] = [
  {
    id: 'builtin:chime',
    title: 'نغمة جرس هادئة',
    titleEn: 'Calm Bell',
    kind: 'tone',
    description: 'ورتان متساويان، مناسبة للتنبيه اللطيف.',
    descriptionEn: 'Two even notes for a gentle alert.',
  },
  {
    id: 'builtin:asc',
    title: 'نغمة تنبيه صاعدة',
    titleEn: 'Rising Chime',
    kind: 'tone',
    description: 'ثلاث نغمات متصاعدة، مناسبة للتذكير قبْل الأذان.',
    descriptionEn: 'Three rising notes, for a reminder before the adhan.',
  },
  {
    id: 'builtin:soft',
    title: 'نغمة خفيفة',
    titleEn: 'Soft Tone',
    kind: 'tone',
    description: 'نغمة واحدة قصيرة، جيدة للتذكير اللافت دون ازعاج.',
    descriptionEn: 'One short note, noticeable without being intrusive.',
  },
  {
    id: 'builtin:silent',
    title: 'صامت',
    titleEn: 'Silent',
    kind: 'silent',
    description: 'إشعار داخل التطبيق بدون صوت.',
    descriptionEn: 'In-app notification with no sound.',
  },
];

export function soundTitle(id: string | undefined, isEn = false): string {
  const found = BUILTIN_SOUNDS.find(sound => sound.id === id);
  if (!found) return isEn ? (id ? 'Custom sound' : 'Default') : (id ? 'صوت مخصص' : 'افتراضي');
  return isEn ? (found.titleEn ?? found.title) : found.title;
}

let context: AudioContext | null = null;
let unlocked = false;

function audioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor = window.AudioContext ?? (window as {webkitAudioContext?: typeof AudioContext}).webkitAudioContext;
  if (!Ctor) return null;
  if (!context) context = new Ctor();
  return context;
}

/** يفتح قفل Web Audio API عند أول تفاعل للمستخدم حتى تعمل النغمات المجدولة لاحقًا بدون كتم. */
export function unlockBuiltInAudioContext(): void {
  const ctx = audioContext();
  if (!ctx) return;
  const playSilentSample = () => {
    if (unlocked || ctx.state !== 'running') return;
    try {
      const buffer = ctx.createBuffer(1, 1, 22050);
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      src.connect(ctx.destination);
      src.start(0);
      unlocked = true;
    } catch { /* ignore */ }
  };
  if (ctx.state === 'suspended') {
    void ctx.resume().then(playSilentSample).catch(() => {});
  } else {
    playSilentSample();
  }
}

type Tone = {frequency: number; start: number; duration: number};

const melodies: Record<string, Tone[]> = {
  'builtin:chime': [
    {frequency: 523.25, start: 0, duration: 0.45},
    {frequency: 392.00, start: 0.5, duration: 0.45},
  ],
  'builtin:asc': [
    {frequency: 392.00, start: 0, duration: 0.18},
    {frequency: 493.88, start: 0.2, duration: 0.18},
    {frequency: 587.33, start: 0.4, duration: 0.25},
  ],
  'builtin:soft': [
    {frequency: 440.00, start: 0, duration: 0.22},
  ],
};

function scheduleMelody(ctx: AudioContext, melody: Tone[]): void {
  const baseTime = ctx.currentTime;
  for (const tone of melody) {
    const oscillator = ctx.createOscillator();
    const gain = ctx.createGain();
    oscillator.type = 'sine';
    oscillator.frequency.value = tone.frequency;
    gain.gain.setValueAtTime(0, baseTime + tone.start);
    gain.gain.linearRampToValueAtTime(0.26, baseTime + tone.start + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0008, baseTime + tone.start + tone.duration);
    oscillator.connect(gain).connect(ctx.destination);
    oscillator.start(baseTime + tone.start);
    oscillator.stop(baseTime + tone.start + tone.duration + 0.05);
  }
}

/** يشغّل نغمة مدمجة مُولَّدة. تعيد false إذا لم يكن الصوت مدمجًا بنغمة مُولَّدة */
export function playBuiltInTone(id: string): boolean {
  const melody = melodies[id];
  const ctx = audioContext();
  if (!melody || !ctx) return false;
  if (ctx.state === 'running') {
    scheduleMelody(ctx, melody);
    return true;
  }
  void ctx.resume().then(() => {
    if (ctx.state === 'running') {
      scheduleMelody(ctx, melody);
    }
  }).catch(() => {});
  return true;
}

/** معاينة أي صوت: نغمة مدمجة أو رابط (مرفوع محليًا أو من مكتبة السحابة) */
export function previewSound(sound: SoundOption): void {
  if (sound.id === 'builtin:silent') return;
  if (playBuiltInTone(sound.id)) return;
  if (!sound.url) return;
  try {
    const audio = new Audio(sound.url);
    audio.volume = 0.9;
    void audio.play().catch(() => {
      // المتصفح قد يمنع التشغيل قبل تفاعل المستخدم؛ نترك أثرًا بدل الصمت.
      noteNotifFailure('sound-preview');
    });
  } catch {
    noteNotifFailure('sound-preview');
  }
}

/** إيقاف أي تسجيل جارٍ (النغمات المولّدة تنتهي وحد ذاتها) */
export function stopSoundPreview(active: HTMLAudioElement | null): void {
  if (active) try {active.pause()} catch {}
}
