# Al-Rabbaniyyun (الربانيون) — Full Internationalization (i18n) & Localization (l10n) Audit & Implementation Report

> **Implementation record, not device sign-off:** the source implementation described below is present, but the Android notification/media/device checklist in §4 remains unchecked. Native runtime behavior has not been verified on a physical Android device.

## 1. Architecture Overview
**Al-Rabbaniyyun** (`com.alrabbaniyoon.app`) is a hybrid **Capacitor + React/TypeScript + Native Android (Java)** application.  
The implementation provides Arabic (`ar`, RTL) ↔ English (`en`, LTR) locale switching across the UI layer and native Android resources/services; timing, persistence, and notification behavior still require the device checks listed below:

1. **Android Native Layer (`android/app/src/main/`)**:
   - `res/values/strings.xml` (English default, 58 grouped resources, zero duplicates)
   - `res/values-ar/strings.xml` (Arabic parity for all translatable resources)
   - `LocaleHelper.java` — Language Manager using `SharedPreferences` (`rb_locale_prefs`), modern `AppCompatDelegate.setApplicationLocales()` (zero deprecated `updateConfiguration` APIs), and `createConfigurationContext()` for background `Service` and `BroadcastReceiver` notification builders.
   - `LocalePlugin.java` — Capacitor plugin (`getLocale`, `setLocale`) registered in `MainActivity.java`.
   - `MainActivity.java` — Calls `LocaleHelper.applySavedLocale(this)` on startup before `super.onCreate(...)`.
   - `AndroidManifest.xml` — Already configured with `android:supportsRtl="true"` and `android:configChanges="...|locale|..."`.

2. **Web / React Layer (`src/i18n/`)**:
   - `src/i18n/locale.ts` — Core locale manager (`rb.locale.v1` persistence, default `'ar'`, instant `<html lang dir>` updates, `document.title` sync, Capacitor `LocalePlugin` bridge, `useLocale()`, `useT()`, `t()`).
   - `src/i18n/translations/ar.ts` & `src/i18n/translations/en.ts` — Strongly typed bilingual dictionaries with natural Islamic English terminology (`Quran`, `Surahs`, `Adhkar`, `Dua`, `Hadiths`, `Prayer Times`, `Qibla`, `Tasbeeh`, `Sadaqah`, `Zakat`, `Fajr/Dhuhr/Asr/Maghrib/Isha`).
   - `src/i18n/LanguageToggle.tsx` — Compact `<LanguageToggle />` placed directly beside `<AppearanceToggle />` inside `.top-actions-pill` in the header, plus `<LanguagePanel />` radio selector in Settings → General.
   - `src/i18n/ltr.css` — Zero-`!important` LTR layout adaptations (flipping directional icons, sidebar borders, mobile topbar responsive scaling, sacred Arabic RTL isolation).
   - `src/i18n/phrase-map.ts` & `src/i18n/dom-bridge.ts` — Leak-free `MutationObserver` localization bridge translating secondary lazy subviews in English mode and restoring exact original Arabic nodes on switch back, while strictly skipping sacred Arabic scripture (`[data-no-translate]`, `[lang="ar"]`, `.mushaf-page`, `.quran-text`, `.hero-ayah-text`, `.hadith-arabic`, `.typo-adhkar`, etc.).

---

## 2. Localization Audit Report

### A. Native Android Java Files (All Hardcoded Strings Migrated to `res/values*/strings.xml`)

| File | Line | Previous Hardcoded Arabic Text | Resource Key (`R.string.*`) | English Translation |
|---|---:|---|---|---|
| `AdhanAlarmReceiver.java` | 50 | `حان وقت الصلاة` | `adhan_default_title` | `Time for Prayer` |
| `AdhanAlarmReceiver.java` | 156 | `إيقاف` | `action_stop` | `Stop` |
| `AdhanPlaybackService.java` | 114 | `أذان الصلاة` | `adhan_service_default_title` | `Prayer Adhan` |
| `AdhanPlaybackService.java` | 169 | `جارٍ تشغيل الأذان…` | `adhan_playing_status` | `Playing Adhan…` |
| `AdhanPlaybackService.java` | 177 | `إيقاف الأذان` | `adhan_action_stop` | `Stop Adhan` |
| `ReminderAlarmService.java` | 132 | `تذكير` | `reminder_default_title` | `Reminder` |
| `ReminderAlarmService.java` | 185 | `إيقاف` | `action_stop` | `Stop` |
| `ReminderAlarmService.java` | 187 | `تأجيل X د` | `action_snooze_format` | `Snooze %1$s m` |
| `CustomSounds.java` | 31, 167 | `تذكيرات بصوت مخصص` + desc | `channel_reminder_custom_name` / `_desc` | `Custom Sound Reminders` |
| `NativeReminderQueue.java` | 454–455 | `تذكيرات الصلاة بدون صوت` + desc | `channel_prayer_silent_name` / `_desc` | `Silent Prayer Reminders` |
| `NativeReminderQueue.java` | 461–462 | `منبه التذكير (وضع المنبه)` + desc | `channel_reminder_alarm_name` / `_desc` | `Reminder Alarm (Alarm Mode)` |
| `NativeReminderQueue.java` | 469–470 | `تنبيهات عامة` + desc | `channel_general_name` / `_desc` | `General Alerts` |
| `NativeReminderQueue.java` | 580, 582 | `إيقاف`, `تأجيل X د` | `action_stop`, `action_snooze_format` | `Stop`, `Snooze %1$s m` |
| `BackgroundAudioService.java` | 171, 1395, 1441 | `الربانيون` | `app_name` | `Al-Rabbaniyyun` |
| `BackgroundAudioService.java` | 478 | `لا توجد مقاطع صوتية صالحة للتشغيل.` | `audio_error_no_valid_tracks` | `No valid audio tracks available to play.` |
| `BackgroundAudioService.java` | 543, 1034 | `تعذر تحميل المقطع الصوتي.` | `audio_error_load_failed` | `Unable to load the audio track.` |
| `BackgroundAudioService.java` | 987 | `تعذر بدء التشغيل الصوتي.` | `audio_error_start_failed` | `Unable to start audio playback.` |
| `BackgroundAudioService.java` | 1009 | `تعذر تشغيل الصوت. تحقق من الاتصال بالإنترنت.` | `audio_error_network_failed` | `Unable to play audio. Please check your internet connection.` |
| `BackgroundAudioService.java` | 1126 | `تعذر تغيير سرعة التشغيل.` | `audio_error_speed_failed` | `Unable to change playback speed.` |
| `BackgroundAudioService.java` | 1357, 1360 | `التشغيل الصوتي في الخلفية` + desc | `channel_background_audio_name` / `_desc` | `Background Audio Playback` |
| `BackgroundAudioService.java` | 1446 | `جارٍ التحميل… • ` | `media_loading_prefix` | `Loading… • %1$s` |
| `BackgroundAudioService.java` | 1485–1509 | `السابق` / `إيقاف مؤقت` / `تشغيل` / `التالي` / `إغلاق` | `media_action_*` | `Previous` / `Pause` / `Play` / `Next` / `Close` |
| `BackgroundAudioService.java` | 1528–1530 | `أذكار المسلم` / `بث الحرمين المباشر` / `القرآن الكريم` | `media_category_*` | `Muslim Adhkar` / `Haramain Live` / `Noble Quran` |
| `BackgroundAudioPlugin.java` | 254, 297 | `لا يوجد صوت أذان متاح على هذا الجهاز…` | `adhan_error_no_sound` / `_short` | `No Adhan audio is available on this device…` |
| `BackgroundAudioPlugin.java` | 258–259 | `تجربة الأذان` / `صوت تجريبي لاختبار تنبيه الأذان` | `adhan_test_title` / `adhan_test_body` | `Test Adhan` / `Sample audio to verify your Adhan alert` |
| `NativeAdhanPlanner.java` | 121–122 | `حان وقت صلاة X` / `وقت X: HH:mm` | Optional `spec.lang` (`"en"`/`"ar"`) | `Time for <Prayer> Prayer` / `<Prayer> time: HH:mm` |

### B. Primary React / TypeScript Views Audited & Directly Localized

| File | Key Elements Localized & Fixed |
|---|---|
| `src/features/app-shell/AppShell.tsx` | Added `<LanguageToggle />` beside `<AppearanceToggle />`; localized sidebar, topbar, breadcrumbs, footer, offline pill, mobile nav; flipped `ChevronLeft`/`ChevronRight` in LTR. |
| `src/App.tsx` | Mounted `useLocaleDomBridge(locale)`; localized `crumbs`, `dailySuiteViews`, loading/error states, exit toast; removed hardcoded `dir="rtl"` from non-sacred containers. |
| `src/navigation/sections.ts` | Added `labelEn`, `shortLabelEn`, and locale-aware `sectionLabel(view, locale)`. |
| `src/AppearanceToggle.tsx` | Localized Light/Dark labels, ARIA labels, and Settings Appearance panel. |
| `src/FontScalePanel.tsx` | Localized text-size controls & preview copy while preserving Arabic dhikr preview (`lang="ar"`). |
| `src/features/settings/SettingsView.tsx` | Added `<LanguagePanel />`; removed hardcoded `dir="rtl"` on `.settings-hub`; localized all 5 tabs, Plus card, Backup/Storage, Privacy section, version bar, and toast messages. |
| `src/features/home/HomeView.tsx` | Localized Hijri/Gregorian dates, hero greeting, agenda card, feature grid, large cards, Sahih Muslim quote, directional arrows; protected sacred Quranic ayah with `lang="ar" data-no-translate="true"`. |
| `src/features/home/HomeDashboard.tsx` | Localized Next Prayer card (`Fajr`, `Dhuhr`, `Asr`, `Maghrib`, `Isha`), countdowns, Upcoming Reminders card, and chevron direction. |
| `src/hijri.ts` | Added English Hijri month names (`Muharram`…`Dhul Hijjah`) via optional `locale` parameter. |
| `src/views/NotificationCenter.tsx` | Localized bell badge ARIA labels, dialog header, categories, timestamps, empty states, confirm dialog, and action buttons. |
| `src/subscription/SubscriptionPrompt.tsx` | Localized Al-Rabbaniyyun Plus modal, 9 contextual reasons, 6 benefits, Monthly/Yearly/Lifetime plans, CTAs, and purchase/restore status messages. |
| `src/components/MiniAudioPlayer.tsx` | Removed hardcoded `dir="rtl"`, flipped `SkipBack`/`SkipForward` for LTR vs RTL, and localized player labels. |
| `src/online.tsx` & `src/InstallApp.tsx` | Removed hardcoded `dir="rtl"` and localized offline notices, internet badges, and install prompts. |

---

## 3. Data & Content Multilingual Strategy

| Content Category | Strategy | Rationale |
|---|---|---|
| **Quranic Verses & Mushaf Pages** | **Keep pure Arabic (`dir="rtl" lang="ar"`)**; optional English translation displayed underneath via Tafsir/Translation pack. | Quranic Uthmani script must never be machine-altered or auto-translated inline. |
| **Prophetic Adhkar & Duas** | **Keep Arabic matn (`lang="ar"`)**; localize category headers, counts, and UI controls in English. | Authentic Arabic wording is essential for recitation; English UI makes navigation effortless. |
| **Prophetic Hadiths** | **Keep Arabic matn (`lang="ar"`)**; localize library UI chrome, filters, and search labels. | Preserves scholarly accuracy of the Arabic text. |
| **User-Created Data (Tasks, Goals, Journal)** | **Store verbatim in user's written language** (`localStorage` / IndexedDB). | User notes must never be overwritten when toggling UI language. |
| **Dates & Prayer Times** | **Dynamic `Intl.DateTimeFormat`** (`ar-EG-u-nu-latn` vs `en-US`) + bilingual Umm al-Qura Hijri month formatter (`src/hijri.ts`). | Natural date & clock formatting in both locales without external APIs. |
| **Android Notification Channels & Actions** | Implemented through `LocaleHelper.localizedContext(context)` and localized resources. | Background AlarmManager/Foreground Service display and channel behavior are not device-verified; see the unchecked Android checklist below. |

---

## 4. Localization Test Checklist

- [ ] **First Launch**: Defaults to Arabic (`dir="rtl" lang="ar"`), existing user data intact, zero console errors.
- [ ] **Header Language Toggle**: Tap `EN` button next to the Light/Dark mode icon → entire UI switches immediately to English (`dir="ltr" lang="en"`), button updates to `ع`.
- [ ] **Persistence Across Restart**: Reload app / cold-start Android APK → selected language remains active without flickering or resetting.
- [ ] **Settings Language Selector**: Switch Arabic ↔ English from Settings → General → App Language; confirm header toggle stays synchronized.
- [ ] **RTL ↔ LTR Navigation & Icons**: Verify sidebar border, back arrows, breadcrumbs (`>` in LTR, `<` in RTL), card chevrons, and MiniAudioPlayer Prev/Next icons flip cleanly.
- [ ] **Sacred Text Preservation**: Open Home hero ayah, Mushaf, Adhkar, and Hadiths in English mode → verify Arabic Quran/Hadith/Dhikr text stays crisp RTL Arabic.
- [ ] **Light & Dark Mode Matrix**: Verify readability, contrast, and zero truncation/overlap across Arabic+Light, Arabic+Dark, English+Light, English+Dark on 360px/390px mobile and 1280px desktop.
- [ ] **Offline Mode**: Disconnect network in English mode → verify offline pill and OfflineNotice display in English.
- [ ] **Notifications & Media Controls (Android)**: Trigger Test Adhan and background Quran playback in English mode → verify Android notification titles, Stop/Snooze actions, and media buttons display in English.
- [ ] **Orientation & Accessibility**: Rotate screen and test Large / Extra Large font scale in Settings → verify no overlapping buttons or clipped labels; screen-reader `aria-label` attributes match active language.

---

## 5. Potential Risks & Recommended Mitigations

1. **Android Notification Channel Caching (API 26+)**: Once Android creates a `NotificationChannel`, its display name is cached by the OS until `createNotificationChannel()` is called again with an updated name. *Mitigation*: `LocaleHelper.setLocale()` updates the app locale immediately; optionally re-invoke `createNotificationChannel` on locale change if you want OS Settings channel names to update immediately without waiting for next trigger.
2. **Legacy Deep Subviews with Hardcoded Phrases**: Secondary views outside the core 14 explicitly localized modules rely on `dom-bridge.ts` (`UI_PHRASE_MAP`). *Mitigation*: Incrementally migrate any remaining long prose paragraphs in secondary subviews to `useT()` keys in `src/i18n/translations/{ar,en}.ts` as future features evolve.
3. **Narrow Mobile Screens (360px)**: Adding a 4th icon (`LanguageToggle`) inside `.top-actions-pill` reduces horizontal space for `"Al-Rabbaniyyun"` in the topbar. *Mitigation*: Applied responsive `clamp(1.06rem, 3.8vw, 1.5rem)` in `topbar-brand-a.css` (zero new `!important`) and verified zero overlap on 390px/360px viewports.
