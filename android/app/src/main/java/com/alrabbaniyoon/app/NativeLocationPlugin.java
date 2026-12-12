package com.alrabbaniyoon.app;

import android.Manifest;
import android.content.Context;
import android.content.pm.PackageManager;
import android.location.Location;
import android.location.LocationListener;
import android.location.LocationManager;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.util.ArrayList;
import java.util.List;

/**
 * قراءة موقع الجهاز الحالي عبر LocationManager مباشرة.
 *
 * لماذا لا نعتمد على @capacitor/geolocation هنا: مسار الاحتياطي داخل مكتبة Ionic
 * (IONGLOCFallbackHelper.getCurrentLocation) يستدعي continuation.resume() لكل تحديث موقع
 * حتى بعد أول تحديث، فيرمي IllegalStateException "Already resumed" ويُسقِط التطبيق على
 * الأجهزة التي لا يتوفر فيها Fused Location Provider (شوهد على API 28). الخطأ موجود في
 * أحدث نسخة من المكتبة أيضًا (4.1.0)، لذلك نقرأ الموقع بأنفسنا مع حارس تسليم واحد.
 *
 * المنطق: قراءة واحدة فقط، أول تحديث يفوز، ثم نُلغي الاشتراك فورًا؛ ومهلة صريحة تُلغي
 * الاشتراك وترفض الوعد بدل أن يبقى الزر «جارٍ التحديد» إلى الأبد.
 */
@CapacitorPlugin(name = "NativeLocation")
public class NativeLocationPlugin extends Plugin {

    private static final int DEFAULT_TIMEOUT_MS = 15000;

    private final Object lock = new Object();
    private LocationManager locationManager;
    private Handler handler;
    private LocationListener listener;
    private PluginCall pendingCall;
    private Runnable timeoutRunnable;
    private boolean settled = true;
    private int requestSeq = 0;

    private LocationManager manager() {
        if (locationManager == null) {
            Context ctx = getContext();
            if (ctx != null) {
                locationManager = (LocationManager) ctx.getSystemService(Context.LOCATION_SERVICE);
            }
        }
        return locationManager;
    }

    private boolean hasLocationPermission() {
        Context ctx = getContext();
        if (ctx == null) return false;
        boolean fine = ctx.checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED;
        boolean coarse = ctx.checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED;
        return fine || coarse;
    }

    @PluginMethod
    public void getCurrentLocation(PluginCall call) {
        if (!hasLocationPermission()) {
            call.reject("Location permission denied", "denied");
            return;
        }
        LocationManager lm = manager();
        if (lm == null) {
            call.reject("Location services unavailable", "unavailable");
            return;
        }

        int timeout = call.getInt("timeout", DEFAULT_TIMEOUT_MS);
        if (timeout <= 0) timeout = DEFAULT_TIMEOUT_MS;
        int maximumAge = call.getInt("maximumAge", 0);
        boolean highAccuracy = Boolean.TRUE.equals(call.getBoolean("enableHighAccuracy", true));

        // آخر موقع معروف يُقبل فقط إذا كان داخل maximumAge (0 = ممنوع الاعتماد على الكاش).
        Location cached = bestCachedLocation(lm, maximumAge);
        if (cached != null) {
            JSObject ret = locationToJs(cached);
            ret.put("source", "cache");
            call.resolve(ret);
            return;
        }

        List<String> providers = providersToUse(lm, highAccuracy);
        if (providers.isEmpty()) {
            call.reject("Location services are disabled", "unavailable");
            return;
        }

        PluginCall superseded;
        final int seq;
        final LocationListener activeListener;
        final Runnable activeTimeout;
        synchronized (lock) {
            // إلغاء أي طلب سابق ما زال ينتظر حتى لا يتسرب المستمع أو يعلق الوعد السابق.
            clearUpdatesLocked();
            superseded = pendingCall;
            pendingCall = call;
            settled = false;
            seq = ++requestSeq;
            if (handler == null) handler = new Handler(Looper.getMainLooper());

            activeListener = new LocationListener() {
                @Override
                public void onLocationChanged(Location location) {
                    // حارس التسليم الواحد: أول تحديث فقط يُحلّ الوعد، وأي تحديث تالٍ يُتجاهل
                    // بهدوء بدل استدعاء resume مرة ثانية (هذا هو سبب الانهيار في المكتبة).
                    deliver(seq, location, "sensor");
                }

                @Override
                public void onStatusChanged(String provider, int status, Bundle extras) {
                    // لا شيء: ننتظر onLocationChanged أو المهلة.
                }

                @Override
                public void onProviderEnabled(String provider) {
                    // لا شيء.
                }

                @Override
                public void onProviderDisabled(String provider) {
                    // لا شيء: إن تعطّل كل مزوّد تنتهي المهلة ويرفض الوعد.
                }
            };
            listener = activeListener;

            activeTimeout = new Runnable() {
                @Override
                public void run() {
                    PluginCall waiting = null;
                    synchronized (lock) {
                        if (settled || seq != requestSeq) return;
                        settled = true;
                        clearUpdatesLocked();
                        waiting = pendingCall;
                        pendingCall = null;
                    }
                    if (waiting != null) {
                        waiting.reject("Location request timed out", "timeout");
                    }
                }
            };
            timeoutRunnable = activeTimeout;
        }

        if (superseded != null) {
            superseded.reject("Superseded by a newer location request", "superseded");
        }

        try {
            for (String provider : providers) {
                lm.requestLocationUpdates(provider, 0L, 0f, activeListener, Looper.getMainLooper());
            }
        } catch (SecurityException e) {
            synchronized (lock) {
                if (seq == requestSeq) {
                    clearUpdatesLocked();
                    settled = true;
                    pendingCall = null;
                }
            }
            call.reject("Location permission denied", "denied");
            return;
        } catch (IllegalArgumentException e) {
            synchronized (lock) {
                if (seq == requestSeq) {
                    clearUpdatesLocked();
                    settled = true;
                    pendingCall = null;
                }
            }
            call.reject("Location services unavailable", "unavailable");
            return;
        }

        synchronized (lock) {
            if (!settled && seq == requestSeq && handler != null) {
                handler.postDelayed(activeTimeout, timeout);
            }
        }
    }

    /** يُحلّ الوعد مرة واحدة فقط؛ أي نداء بعد ذلك لا يفعل شيئًا. */
    private void deliver(int seq, Location location, String source) {
        PluginCall waiting;
        synchronized (lock) {
            if (settled || seq != requestSeq) return;
            settled = true;
            clearUpdatesLocked();
            waiting = pendingCall;
            pendingCall = null;
        }
        if (waiting == null) return;
        JSObject ret = locationToJs(location);
        ret.put("source", source);
        waiting.resolve(ret);
    }

    private void clearUpdatesLocked() {
        if (handler != null && timeoutRunnable != null) {
            handler.removeCallbacks(timeoutRunnable);
            timeoutRunnable = null;
        }
        LocationManager lm = manager();
        if (lm != null && listener != null) {
            try {
                lm.removeUpdates(listener);
            } catch (SecurityException e) {
                // الإذن سُحب أثناء القراءة: لا شيء نفعله، الاشتراك سينتهي مع العملية.
            }
        }
        listener = null;
    }

    private Location bestCachedLocation(LocationManager lm, int maximumAge) {
        if (maximumAge <= 0) return null;
        Location best = null;
        try {
            for (String provider : lm.getProviders(true)) {
                Location candidate = lm.getLastKnownLocation(provider);
                if (candidate == null) continue;
                if (best == null || candidate.getTime() > best.getTime()) best = candidate;
            }
        } catch (SecurityException e) {
            return null;
        }
        if (best == null) return null;
        return (System.currentTimeMillis() - best.getTime()) <= maximumAge ? best : null;
    }

    private List<String> providersToUse(LocationManager lm, boolean highAccuracy) {
        List<String> out = new ArrayList<>();
        List<String> enabled;
        try {
            enabled = lm.getProviders(true);
        } catch (SecurityException e) {
            return out;
        }
        boolean gps = enabled.contains(LocationManager.GPS_PROVIDER);
        boolean network = enabled.contains(LocationManager.NETWORK_PROVIDER);
        if (highAccuracy) {
            if (gps) out.add(LocationManager.GPS_PROVIDER);
            if (network) out.add(LocationManager.NETWORK_PROVIDER);
        } else {
            if (network) out.add(LocationManager.NETWORK_PROVIDER);
            if (gps) out.add(LocationManager.GPS_PROVIDER);
        }
        return out;
    }

    private JSObject locationToJs(Location location) {
        JSObject ret = new JSObject();
        ret.put("latitude", location.getLatitude());
        ret.put("longitude", location.getLongitude());
        ret.put("accuracy", location.hasAccuracy() ? location.getAccuracy() : 0);
        ret.put("time", location.getTime());
        ret.put("provider", location.getProvider() == null ? "" : location.getProvider());
        return ret;
    }

    @Override
    protected void handleOnDestroy() {
        synchronized (lock) {
            settled = true;
            requestSeq++;
            clearUpdatesLocked();
            pendingCall = null;
        }
        super.handleOnDestroy();
    }
}
