import type {AchievementDigest} from './monthly-digest';
import {toLatinDigits} from '../lib/ui-numbers';

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines = 3,
): string[] {
  const words = text.trim().split(/\s+/);
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth || !current) {
      current = candidate;
    } else {
      lines.push(current);
      current = word;
      if (lines.length === maxLines - 1) break;
    }
  }
  if (current) lines.push(current);
  return lines.slice(0, maxLines);
}

/**
 * Renders a privacy-safe, serene 1080x1350 PNG summary card via HTML5 Canvas.
 * Never prints private reflection text or Takhliyah habit titles.
 */
export async function renderDigestCardBlob(digest: AchievementDigest): Promise<Blob> {
  const W = 1080;
  const H = 1350;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D unavailable');

  const isEn = digest.locale === 'en';
  const isRamadan = digest.mode === 'ramadan';
  const num = (v: number) => toLatinDigits(v);

  // Background gradient
  const bg = ctx.createLinearGradient(0, 0, W, H);
  if (isRamadan) {
    bg.addColorStop(0, '#0d2924');
    bg.addColorStop(0.55, '#123830');
    bg.addColorStop(1, '#0b201c');
  } else {
    bg.addColorStop(0, '#fbf8f1');
    bg.addColorStop(1, '#f0eadb');
  }
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Subtle decorative outer frame
  ctx.strokeStyle = isRamadan ? 'rgba(232, 198, 112, 0.35)' : 'rgba(22, 96, 77, 0.22)';
  ctx.lineWidth = 3;
  drawRoundedRect(ctx, 42, 42, W - 84, H - 84, 40);
  ctx.stroke();

  // Inner soft accent glow at top
  const glow = ctx.createRadialGradient(W / 2, 140, 20, W / 2, 140, 440);
  if (isRamadan) {
    glow.addColorStop(0, 'rgba(232, 198, 112, 0.16)');
    glow.addColorStop(1, 'rgba(232, 198, 112, 0)');
  } else {
    glow.addColorStop(0, 'rgba(22, 96, 77, 0.10)');
    glow.addColorStop(1, 'rgba(22, 96, 77, 0)');
  }
  ctx.fillStyle = glow;
  ctx.fillRect(42, 42, W - 84, 520);

  // Crescent ornament in Ramadan mode or clean diamond star in Monthly mode
  ctx.save();
  ctx.translate(W / 2, 138);
  if (isRamadan) {
    ctx.fillStyle = '#e8c670';
    ctx.beginPath();
    ctx.arc(0, 0, 32, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0f2f29';
    ctx.beginPath();
    ctx.arc(13, -7, 27, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.fillStyle = '#16604d';
    ctx.beginPath();
    ctx.moveTo(0, -24);
    ctx.lineTo(18, 0);
    ctx.lineTo(0, 24);
    ctx.lineTo(-18, 0);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  const fontBase = isEn
    ? 'system-ui, -apple-system, "Segoe UI", sans-serif'
    : '"Cairo", "Tajawal", "Noto Naskh Arabic", system-ui, sans-serif';

  ctx.textAlign = 'center';
  ctx.direction = isEn ? 'ltr' : 'rtl';

  // Brand eyebrow
  ctx.fillStyle = isRamadan ? '#e8c670' : '#16604d';
  ctx.font = `700 28px ${fontBase}`;
  ctx.fillText(isEn ? 'AL-RABBANIYYUN · ACHIEVEMENT DIGEST' : 'الربانيون · حصاد الإنجاز', W / 2, 224);

  // Main title
  ctx.fillStyle = isRamadan ? '#f8f5ec' : '#152521';
  ctx.font = `800 54px ${fontBase}`;
  ctx.fillText(digest.title, W / 2, 302);

  // Subtitle / Hijri date
  ctx.fillStyle = isRamadan ? 'rgba(248, 245, 236, 0.78)' : '#4d605b';
  ctx.font = `600 28px ${fontBase}`;
  const dateSub = digest.hijriSubtitle ? `${digest.subtitle} · ${digest.hijriSubtitle}` : digest.subtitle;
  const subLines = wrapText(ctx, dateSub, W - 180, 2);
  subLines.forEach((line, i) => {
    ctx.fillText(line, W / 2, 362 + i * 38);
  });

  // Headline quote box
  drawRoundedRect(ctx, 88, 444, W - 176, 150, 26);
  ctx.fillStyle = isRamadan ? 'rgba(255, 255, 255, 0.06)' : 'rgba(22, 96, 77, 0.06)';
  ctx.fill();
  ctx.strokeStyle = isRamadan ? 'rgba(232, 198, 112, 0.24)' : 'rgba(22, 96, 77, 0.14)';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = isRamadan ? '#f4f0e4' : '#1a302b';
  ctx.font = `700 30px ${fontBase}`;
  const headlineLines = wrapText(ctx, digest.headline, W - 240, 2);
  const startY = headlineLines.length === 1 ? 528 : 506;
  headlineLines.forEach((line, i) => {
    ctx.fillText(line, W / 2, startY + i * 44);
  });

  // 2x2 KPI tiles (aggregated, 100% privacy-safe)
  const quranVal = digest.quranPages > 0
    ? (isEn ? `${num(digest.quranPages)} pages` : `${num(digest.quranPages)} صفحة`)
    : (isEn ? `${num(digest.quranAyahs)} ayahs` : `${num(digest.quranAyahs)} آية`);

  const tiles = [
    {
      label: isEn ? 'Active Days' : 'أيام الحضور',
      value: `${num(digest.activeDays)} / ${num(Math.max(1, digest.elapsedDays))}`,
      sub: digest.bestStreakDays >= 2
        ? (isEn ? `Best streak: ${num(digest.bestStreakDays)} days` : `أطول سلسلة: ${num(digest.bestStreakDays)} أيام`)
        : (isEn ? 'Steady presence' : 'حضور هادئ'),
    },
    {
      label: isEn ? 'Noble Quran' : 'القرآن الكريم',
      value: quranVal,
      sub: digest.quranAyahs > 0 && digest.quranPages > 0
        ? (isEn ? `+ ${num(digest.quranAyahs)} ayahs` : `+ ${num(digest.quranAyahs)} آية`)
        : (isEn ? 'Recitation & Hifz' : 'تلاوة وحفظ'),
    },
    {
      label: isEn ? 'Wirds & Adhkar' : 'الأوراد والأذكار',
      value: num(digest.wirdsCompleted + digest.adhkarCompleted),
      sub: digest.prayersLogged > 0
        ? (isEn ? `${num(digest.prayersLogged)} prayers logged` : `${num(digest.prayersLogged)} صلاة مسجلة`)
        : (isEn ? 'Daily remembrance' : 'ذكر وورد يومي'),
    },
    {
      label: isEn ? 'Growth Tracks' : 'مسارات التغيير',
      value: isEn ? `${num(digest.tracksDoneMarks)} days` : `${num(digest.tracksDoneMarks)} يوم`,
      sub: digest.reflectionsCount > 0
        ? (isEn ? `${num(digest.reflectionsCount)} reflections` : `${num(digest.reflectionsCount)} وقفات محاسبة`)
        : (isEn ? 'Self-growth & Muhasabah' : 'تزكية ومحاسبة'),
    },
  ];

  const cardW = 434;
  const cardH = 212;
  const gap = 36;
  const gridX = (W - (cardW * 2 + gap)) / 2;
  const gridY = 638;

  tiles.forEach((tile, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const x = gridX + col * (cardW + gap);
    const y = gridY + row * (cardH + gap);

    drawRoundedRect(ctx, x, y, cardW, cardH, 28);
    ctx.fillStyle = isRamadan ? 'rgba(255, 255, 255, 0.07)' : '#ffffff';
    ctx.fill();
    ctx.strokeStyle = isRamadan ? 'rgba(232, 198, 112, 0.22)' : 'rgba(22, 96, 77, 0.14)';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = isRamadan ? '#e8c670' : '#16604d';
    ctx.font = `700 26px ${fontBase}`;
    ctx.fillText(tile.label, x + cardW / 2, y + 60);

    ctx.fillStyle = isRamadan ? '#ffffff' : '#132420';
    ctx.font = `800 50px ${fontBase}`;
    ctx.fillText(tile.value, x + cardW / 2, y + 128);

    ctx.fillStyle = isRamadan ? 'rgba(244, 240, 228, 0.72)' : '#576b66';
    ctx.font = `600 23px ${fontBase}`;
    ctx.fillText(tile.sub, x + cardW / 2, y + 176);
  });

  // Strongest pillar / Hadith footer
  const footY = 1152;
  if (digest.strongestArea) {
    ctx.fillStyle = isRamadan ? '#e8c670' : '#16604d';
    ctx.font = `700 28px ${fontBase}`;
    ctx.fillText(
      isEn
        ? `Strongest pillar: ${digest.strongestArea.label}`
        : `أبرز ما ثبتَّ عليه: ${digest.strongestArea.label}`,
      W / 2,
      footY,
    );
  }

  ctx.fillStyle = isRamadan ? 'rgba(244, 240, 228, 0.72)' : '#4e615c';
  ctx.font = `600 25px ${fontBase}`;
  ctx.fillText(
    isEn
      ? '“The most beloved deeds to Allah are those done consistently, even if small.”'
      : '«أحب الأعمال إلى الله أدومها وإن قلّ»',
    W / 2,
    footY + 56,
  );

  ctx.fillStyle = isRamadan ? 'rgba(232, 198, 112, 0.65)' : 'rgba(22, 96, 77, 0.65)';
  ctx.font = `700 22px ${fontBase}`;
  ctx.fillText(isEn ? 'Al-Rabbaniyyun App' : 'تطبيق الربانيون', W / 2, footY + 108);

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(blob => {
      if (blob) resolve(blob);
      else reject(new Error('Failed to encode PNG'));
    }, 'image/png');
  });
}

export async function saveOrShareDigestCard(digest: AchievementDigest): Promise<'shared' | 'downloaded'> {
  const blob = await renderDigestCardBlob(digest);
  const safeKey = digest.periodKey.replace(/[^a-zA-Z0-9_-]/g, '-');
  const filename = `rabbaniyun-digest-${safeKey}.png`;

  try {
    const file = new File([blob], filename, {type: 'image/png'});
    if (
      typeof navigator !== 'undefined' &&
      typeof navigator.canShare === 'function' &&
      typeof navigator.share === 'function' &&
      navigator.canShare({files: [file]})
    ) {
      await navigator.share({
        files: [file],
        title: digest.title,
      });
      return 'shared';
    }
  } catch (err) {
    // If user canceled native share sheet, rethrow cancel quietly; otherwise fall back to download
    if (err instanceof Error && err.name === 'AbortError') {
      throw err;
    }
  }

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
  return 'downloaded';
}
