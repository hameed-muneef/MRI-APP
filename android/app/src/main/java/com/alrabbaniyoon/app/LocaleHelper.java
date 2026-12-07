package com.alrabbaniyoon.app;

import android.content.Context;
import android.content.SharedPreferences;
import android.content.res.Configuration;
import android.content.res.Resources;
import android.os.Handler;
import android.os.LocaleList;
import android.os.Looper;

import androidx.appcompat.app.AppCompatDelegate;
import androidx.core.os.LocaleListCompat;

import java.util.Locale;

/**
 * Production Android Language Manager for Al-Rabbaniyyun.
 * - Persists user language choice ("ar" or "en") in SharedPreferences.
 * - Uses modern AppCompatDelegate.setApplicationLocales() (AndroidX per-app language API,
 *   zero deprecated updateConfiguration calls).
 * - Provides localizedContext(Context) so background Services and BroadcastReceivers
 *   always resolve strings in the user's chosen language.
 */
public final class LocaleHelper {

    private static final String PREFS_NAME = "rb_locale_prefs";
    private static final String KEY_LOCALE = "locale";
    /**
     * Locale used when there is neither a stored choice nor a usable device language.
     * Matches the web layer: any device language other than Arabic gets English.
     */
    public static final String FALLBACK_LOCALE = "en";

    private LocaleHelper() {}

    public static String normalize(String lang) {
        if (lang == null) return FALLBACK_LOCALE;
        String clean = lang.trim().toLowerCase(Locale.US);
        if (clean.equals("en") || clean.startsWith("en-") || clean.startsWith("en_")) {
            return "en";
        }
        return "ar";
    }

    /**
     * Device language mapping for a first launch: Arabic gets Arabic, everything else
     * gets English. Kept identical to {@code deviceLocale()} in src/i18n/locale.ts.
     */
    public static String fromDeviceTag(String tag) {
        if (tag == null) return FALLBACK_LOCALE;
        String clean = tag.trim().toLowerCase(Locale.US);
        if (clean.equals("ar") || clean.startsWith("ar-") || clean.startsWith("ar_")) {
            return "ar";
        }
        return FALLBACK_LOCALE;
    }

    /** The system language, independent of any per-app override. */
    public static String deviceLocale() {
        try {
            LocaleList list = Resources.getSystem().getConfiguration().getLocales();
            if (list != null && !list.isEmpty()) {
                return fromDeviceTag(list.get(0).toLanguageTag());
            }
        } catch (RuntimeException ignored) {
            // Fall through to the JVM default below.
        }
        return fromDeviceTag(Locale.getDefault().toLanguageTag());
    }

    /**
     * The locale the app should use right now: the user's stored choice when there is one,
     * otherwise the device language. Used by the plugin, by background services and by the
     * Activity's startup apply, so they can never disagree.
     */
    public static String resolveLocale(Context context) {
        if (context == null) return deviceLocale();
        SharedPreferences prefs = context.getApplicationContext()
            .getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        String saved = prefs.getString(KEY_LOCALE, null);
        return saved == null ? deviceLocale() : normalize(saved);
    }

    /** The stored choice, or the device language when the user has not chosen yet. */
    public static String getSavedLocale(Context context) {
        return resolveLocale(context);
    }

    public static void setLocale(Context context, String lang) {
        if (context == null) return;
        String normalized = normalize(lang);
        SharedPreferences prefs = context.getApplicationContext()
            .getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        prefs.edit().putString(KEY_LOCALE, normalized).apply();
        applyAppLocale(normalized);
    }

    public static void applySavedLocale(Context context) {
        applyAppLocale(resolveLocale(context));
    }

    private static void applyAppLocale(String normalized) {
        Runnable apply = () -> {
            LocaleListCompat desired = LocaleListCompat.forLanguageTags(normalized);
            LocaleListCompat current = AppCompatDelegate.getApplicationLocales();
            if (!desired.equals(current)) {
                AppCompatDelegate.setApplicationLocales(desired);
            }
        };
        if (Looper.myLooper() == Looper.getMainLooper()) {
            apply.run();
        } else {
            new Handler(Looper.getMainLooper()).post(apply);
        }
    }

    /**
     * Returns a Context configured with the user's persisted app locale.
     * Safe for Services, BroadcastReceivers, and Notification builders without mutating globals.
     */
    public static Context localizedContext(Context base) {
        if (base == null) return null;
        String lang = getSavedLocale(base);
        Locale locale = Locale.forLanguageTag(lang);
        Configuration config = new Configuration(base.getResources().getConfiguration());
        config.setLocale(locale);
        config.setLayoutDirection(locale);
        return base.createConfigurationContext(config);
    }

    public static String getString(Context context, int resId) {
        Context loc = localizedContext(context);
        return loc != null ? loc.getString(resId) : "";
    }

    public static String getString(Context context, int resId, Object... formatArgs) {
        Context loc = localizedContext(context);
        return loc != null ? loc.getString(resId, formatArgs) : "";
    }

    public static boolean isEnglish(Context context) {
        return "en".equals(getSavedLocale(context));
    }

    public static String formatSnoozeAction(Context context, int minutes) {
        String digits = isEnglish(context)
            ? String.valueOf(minutes)
            : NativeReminderQueue.arabicDigits(minutes);
        return getString(context, R.string.action_snooze_format, digits);
    }
}
