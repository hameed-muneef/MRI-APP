package com.alrabbaniyoon.app;

import android.content.Context;
import android.content.SharedPreferences;
import android.content.res.Configuration;
import android.os.Handler;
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
    public static final String DEFAULT_LOCALE = "ar";

    private LocaleHelper() {}

    public static String normalize(String lang) {
        if (lang == null) return DEFAULT_LOCALE;
        String clean = lang.trim().toLowerCase(Locale.US);
        if (clean.equals("en") || clean.startsWith("en-") || clean.startsWith("en_")) {
            return "en";
        }
        return "ar";
    }

    public static String getSavedLocale(Context context) {
        if (context == null) return DEFAULT_LOCALE;
        SharedPreferences prefs = context.getApplicationContext()
            .getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        return normalize(prefs.getString(KEY_LOCALE, DEFAULT_LOCALE));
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
        applyAppLocale(getSavedLocale(context));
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
