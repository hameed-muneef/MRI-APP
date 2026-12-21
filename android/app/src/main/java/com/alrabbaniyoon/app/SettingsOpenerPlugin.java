package com.alrabbaniyoon.app;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.PowerManager;
import android.provider.Settings;

import androidx.core.app.NotificationManagerCompat;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;

@CapacitorPlugin(name = "SettingsOpener")
public class SettingsOpenerPlugin extends Plugin {

    private static final String[] EXPECTED_ADHAN_RAW_NAMES = {
        "adhan_almulla",
        "adhan_ahmad",
        "adhan_madinah",
        "adhan_madinah2",
        "adhan_mohammed",
        "adhan_hamad",
        "adhan_alafasy",
        "adhan_qatami",
        "adhan_hamathani",
        "adhan_aqsa",
        "adhan_nabawi"
    };

    @Override
    protected void handleOnResume() {
        super.handleOnResume();
        notifyListeners("appResumed", new JSObject());
    }

    private boolean launchIntent(Intent intent) {
        Context context = getContext();
        if (context == null) {
            return false;
        }
        PackageManager pm = context.getPackageManager();
        if (pm == null || intent.resolveActivity(pm) == null) {
            return false;
        }
        try {
            if (getActivity() != null) {
                getActivity().startActivity(intent);
            } else {
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                context.startActivity(intent);
            }
            return true;
        } catch (ActivityNotFoundException | SecurityException e) {
            return false;
        }
    }

    private Intent buildAppDetailsIntent() {
        Intent intent = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS);
        intent.setData(Uri.fromParts("package", getContext().getPackageName(), null));
        return intent;
    }


    // ---------- أصوات التذكير المخصصة: تُنسخ إلى مساحة التطبيق، ولا تغادر الجهاز ----------

    /** saveNativeCustomSound({key, base64, ext}) → {saved, soundKey} أو {saved:false, error}. */
    @PluginMethod
    public void saveNativeCustomSound(PluginCall call) {
        JSObject ret = new JSObject();
        String key = call.getString("key", "");
        String ext = call.getString("ext", "");
        String base64 = call.getString("base64", "");
        if (!CustomSounds.isValidKey(key)) {
            ret.put("saved", false);
            ret.put("error", "invalid-key");
            call.resolve(ret);
            return;
        }
        if (!CustomSounds.isValidExt(ext)) {
            ret.put("saved", false);
            ret.put("error", "invalid-ext");
            call.resolve(ret);
            return;
        }
        byte[] bytes;
        try {
            bytes = android.util.Base64.decode(base64 == null ? "" : base64, android.util.Base64.DEFAULT);
        } catch (Throwable t) {
            ret.put("saved", false);
            ret.put("error", "bad-base64");
            call.resolve(ret);
            return;
        }
        if (!CustomSounds.isValidSize(bytes.length)) {
            ret.put("saved", false);
            ret.put("error", "too-large");
            call.resolve(ret);
            return;
        }
        String soundKey = CustomSounds.write(getContext(), key, ext, bytes);
        ret.put("saved", soundKey != null);
        if (soundKey != null) ret.put("soundKey", soundKey);
        else ret.put("error", "write-failed");
        call.resolve(ret);
    }

    /** pruneNativeCustomSounds({keep: string[]}) → {removed}. لا يمسّ «حذف البيانات المحلية». */
    @PluginMethod
    public void pruneNativeCustomSounds(PluginCall call) {
        JSObject ret = new JSObject();
        List<String> keep = new ArrayList<>();
        try {
            JSArray array = call.getArray("keep");
            if (array != null) {
                for (int i = 0; i < array.length(); i++) {
                    String name = array.optString(i, "");
                    if (name != null && !name.isEmpty()) keep.add(name);
                }
            }
        } catch (Throwable ignored) {}
        ret.put("removed", CustomSounds.prune(getContext(), keep));
        call.resolve(ret);
    }

    @PluginMethod
    public void openAppSettings(PluginCall call) {
        JSObject ret = new JSObject();
        try {
            boolean opened = launchIntent(buildAppDetailsIntent());
            ret.put("opened", opened);
            if (!opened) {
                ret.put("error", "activity-not-found");
            }
            call.resolve(ret);
        } catch (Exception e) {
            ret.put("opened", false);
            ret.put("error", e.getMessage() != null ? e.getMessage() : "unknown");
            call.resolve(ret);
        }
    }

    @PluginMethod
    public void openLocationSourceSettings(PluginCall call) {
        JSObject ret = new JSObject();
        try {
            Intent locIntent = new Intent(Settings.ACTION_LOCATION_SOURCE_SETTINGS);
            boolean opened = launchIntent(locIntent);
            boolean fallback = false;
            if (!opened) {
                opened = launchIntent(buildAppDetailsIntent());
                fallback = opened;
            }
            ret.put("opened", opened);
            if (fallback) {
                ret.put("fallback", "app-details");
            } else if (!opened) {
                ret.put("error", "activity-not-found");
            }
            call.resolve(ret);
        } catch (Exception e) {
            ret.put("opened", false);
            ret.put("error", e.getMessage() != null ? e.getMessage() : "unknown");
            call.resolve(ret);
        }
    }

    @PluginMethod
    public void openBatterySettings(PluginCall call) {
        JSObject ret = new JSObject();
        try {
            Intent batteryIntent = new Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS);
            boolean opened = launchIntent(batteryIntent);
            boolean fallback = false;
            if (!opened) {
                opened = launchIntent(buildAppDetailsIntent());
                fallback = opened;
            }
            ret.put("opened", opened);
            if (fallback) {
                ret.put("fallback", "app-details");
            } else if (!opened) {
                ret.put("error", "activity-not-found");
            }
            call.resolve(ret);
        } catch (Exception e) {
            ret.put("opened", false);
            ret.put("error", e.getMessage() != null ? e.getMessage() : "unknown");
            call.resolve(ret);
        }
    }

    @PluginMethod
    public void openExactAlarmSettings(PluginCall call) {
        JSObject ret = new JSObject();
        try {
            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) {
                ret.put("opened", false);
                ret.put("error", "not-required");
                call.resolve(ret);
                return;
            }
            Intent exactIntent = new Intent(
                Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM,
                Uri.parse("package:" + getContext().getPackageName())
            );
            boolean opened = launchIntent(exactIntent);
            boolean fallback = false;
            if (!opened) {
                opened = launchIntent(buildAppDetailsIntent());
                fallback = opened;
            }
            ret.put("opened", opened);
            if (fallback) {
                ret.put("fallback", "app-details");
            } else if (!opened) {
                ret.put("error", "activity-not-found");
            }
            call.resolve(ret);
        } catch (Exception e) {
            ret.put("opened", false);
            ret.put("error", e.getMessage() != null ? e.getMessage() : "unknown");
            call.resolve(ret);
        }
    }

    @PluginMethod
    public void getEnvironmentStatus(PluginCall call) {
        JSObject ret = new JSObject();
        Context context = getContext();
        String pkg = context.getPackageName();

        boolean canScheduleExact = NativeAdhanStore.canScheduleExact(context);

        Boolean ignoringBattery = null;
        PowerManager pm = (PowerManager) context.getSystemService(Context.POWER_SERVICE);
        if (pm != null) {
            ignoringBattery = pm.isIgnoringBatteryOptimizations(pkg);
        }

        boolean notificationsEnabled = NotificationManagerCompat.from(context).areNotificationsEnabled();
        boolean allAdhanPresent = true;
        for (String name : EXPECTED_ADHAN_RAW_NAMES) {
            if (context.getResources().getIdentifier(name, "raw", pkg) == 0) {
                allAdhanPresent = false;
                break;
            }
        }
        boolean hasDefaultAdhan = context.getResources().getIdentifier(NativeAdhanStore.DEFAULT_ADHAN_RAW, "raw", pkg) != 0;

        ret.put("sdkInt", Build.VERSION.SDK_INT);
        ret.put("canScheduleExactAlarms", canScheduleExact);
        if (ignoringBattery != null) {
            ret.put("ignoringBatteryOptimizations", ignoringBattery);
        }
        ret.put("notificationsEnabled", notificationsEnabled);
        ret.put("hasAdhanRawSound", hasDefaultAdhan);
        ret.put("hasAllAdhanRawSounds", allAdhanPresent);
        ret.put("isAdhanPlaying", AdhanPlaybackService.isPlaying());
        ret.put("scheduledAdhanCount", NativeAdhanStore.loadStored(context).size());
        call.resolve(ret);
    }

    /** حالة قناة إشعارات: موجودة؟ بصوت؟ بأي أهمية؟ عشان الشاشة تقدر تقول للمستخدم ليه الإشعار صامت. */
    @PluginMethod
    public void getNotificationChannelState(PluginCall call) {
        Context context = getContext();
        String channelId = NativeReminderQueue.normalizeChannelId(call.getString("channelId", NativeReminderQueue.GENERAL_CHANNEL_ID));
        JSObject ret = new JSObject();
        ret.put("channelId", channelId);
        ret.put("notificationsEnabled", NotificationManagerCompat.from(context).areNotificationsEnabled());
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
            ret.put("supported", false);
            call.resolve(ret);
            return;
        }
        NotificationManager nm = context.getSystemService(NotificationManager.class);
        NotificationChannel ch = nm == null ? null : nm.getNotificationChannel(channelId);
        ret.put("supported", true);
        ret.put("exists", ch != null);
        if (ch != null) {
            ret.put("importance", ch.getImportance());
            ret.put("hasSound", ch.getSound() != null);
            ret.put("sound", ch.getSound() == null ? null : ch.getSound().toString());
            ret.put("vibration", ch.shouldVibrate());
        }
        call.resolve(ret);
    }

    /** إشعار تجريبي على نفس قناة التذكيرات الحقيقية، فاللي يسمعه المستخدم هو اللي هيسمعه في الموعد. */
    @PluginMethod
    public void postTestNotification(PluginCall call) {
        Context context = getContext();
        String channelId = NativeReminderQueue.normalizeChannelId(call.getString("channelId", NativeReminderQueue.GENERAL_CHANNEL_ID));
        String title = call.getString("title", "الربانيون");
        String body = call.getString("body", "");
        JSObject ret = new JSObject();
        try {
            NativeReminderQueue.ensureChannel(context, channelId);
            NativeReminderQueue.post(context, 900001, channelId, title, body == null ? "" : body);
            ret.put("posted", true);
        } catch (Throwable t) {
            ret.put("posted", false);
            ret.put("error", t.getMessage() == null ? "unknown" : t.getMessage());
        }
        call.resolve(ret);
    }

    /** فتح إعدادات القناة نفسها في النظام، لما يكون المستخدم كتمها بنفسه. */
    @PluginMethod
    public void openNotificationChannelSettings(PluginCall call) {
        Context context = getContext();
        String channelId = NativeReminderQueue.normalizeChannelId(call.getString("channelId", NativeReminderQueue.GENERAL_CHANNEL_ID));
        JSObject ret = new JSObject();
        try {
            Intent intent = new Intent(Settings.ACTION_CHANNEL_NOTIFICATION_SETTINGS)
                .putExtra(Settings.EXTRA_APP_PACKAGE, context.getPackageName())
                .putExtra(Settings.EXTRA_CHANNEL_ID, channelId)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            context.startActivity(intent);
            ret.put("opened", true);
        } catch (Throwable t) {
            ret.put("opened", false);
            ret.put("error", t.getMessage() == null ? "unknown" : t.getMessage());
        }
        call.resolve(ret);
    }

    @PluginMethod
    public void ensureNativeAdhanChannel(PluginCall call) {
        Context context = getContext();
        String rawSound = NativeAdhanStore.sanitizeAdhanRawName(call.getString("rawSound"));
        String soundTitle = call.getString("soundTitle");
        String channelId = NativeAdhanStore.ensureAdhanNotificationChannel(context, rawSound, soundTitle);
        NativeAdhanStore.ensurePlaybackServiceChannel(context);
        JSObject ret = new JSObject();
        ret.put("channelId", channelId);
        call.resolve(ret);
    }

    @PluginMethod
    public void scheduleNativeAdhanAlarms(PluginCall call) {
        NativeReminderQueue.suspend(getContext()); // JS re-balances the queue after all prayer alarms are registered
        Context context = getContext();
        JSArray arr = call.getArray("alarms");
        List<NativeAdhanStore.AlarmSpec> specs = new ArrayList<>();
        if (arr != null) {
            for (int i = 0; i < arr.length(); i++) {
                JSONObject obj = arr.optJSONObject(i);
                NativeAdhanStore.AlarmSpec spec = NativeAdhanStore.AlarmSpec.fromJson(obj);
                if (spec != null) {
                    specs.add(spec);
                }
            }
        }
        int scheduled = NativeAdhanStore.scheduleAll(context, specs);
        boolean exact = NativeAdhanStore.canScheduleExact(context);
        JSObject ret = new JSObject();
        ret.put("scheduled", scheduled);
        ret.put("exact", exact);
        call.resolve(ret);
    }

    @PluginMethod
    public void setNativeRecomputeSpec(PluginCall call) {
        String spec = call.getString("spec");
        if (spec == null) { call.reject("spec required"); return; }
        NativeAdhanRecompute.saveSpec(getContext(), spec);
        call.resolve();
    }

    @PluginMethod
    public void setNativeReminderQueue(PluginCall call) {
        String kind = call.getString("kind");
        String items = call.getString("items");
        if (kind == null || items == null) { call.reject("kind and items required"); return; }
        JSObject ret = new JSObject();
        ret.put("armed", NativeReminderQueue.setQueue(getContext(), kind, items));
        call.resolve(ret);
    }

    @PluginMethod
    public void setNativeReminderRules(PluginCall call) {
        String rules = call.getString("rules");
        if (rules == null) { call.reject("rules required"); return; }
        NativeReminderRules.setRules(getContext(), rules);
        call.resolve();
    }

    @PluginMethod
    public void rebalanceNativeReminderQueue(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("armed", NativeReminderQueue.promote(getContext()));
        call.resolve(ret);
    }

    @PluginMethod
    public void clearNativeReminderQueue(PluginCall call) {
        NativeReminderQueue.clearAll(getContext());
        call.resolve();
    }

    @PluginMethod
    public void clearNativeRecomputeSpec(PluginCall call) {
        NativeAdhanRecompute.clearSpec(getContext());
        call.resolve();
    }

    @PluginMethod
    public void getNativeRecomputeState(PluginCall call) {
        JSObject ret = new JSObject();
        try { ret = new JSObject(NativeAdhanRecompute.stateJson(getContext())); } catch (Exception ignored) {}
        call.resolve(ret);
    }

    @PluginMethod
    public void runNativeRecomputeNow(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("result", NativeAdhanRecompute.refresh(getContext(), "app_request"));
        call.resolve(ret);
    }

    @PluginMethod
    public void cancelNativeAdhanAlarms(PluginCall call) {
        int cancelled = NativeAdhanRecompute.cancelAllAndClearSpec(getContext());
        JSObject ret = new JSObject();
        ret.put("cancelled", cancelled);
        call.resolve(ret);
    }

    @PluginMethod
    public void stopNativeAdhan(PluginCall call) {
        Context context = getContext();
        try {
            Intent stopIntent = new Intent(context, AdhanPlaybackService.class);
            stopIntent.setAction(AdhanPlaybackService.ACTION_STOP);
            context.startService(stopIntent);
        } catch (Exception ignored) {}
        JSObject ret = new JSObject();
        ret.put("stopped", true);
        call.resolve(ret);
    }
}
