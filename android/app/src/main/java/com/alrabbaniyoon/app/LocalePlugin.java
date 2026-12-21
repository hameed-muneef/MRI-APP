package com.alrabbaniyoon.app;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Capacitor bridge exposing Android native language persistence and per-app locale sync
 * to the React web layer.
 */
@CapacitorPlugin(name = "LocalePlugin")
public class LocalePlugin extends Plugin {

    @PluginMethod
    public void getLocale(PluginCall call) {
        String locale = LocaleHelper.getSavedLocale(getContext());
        JSObject ret = new JSObject();
        ret.put("locale", locale);
        call.resolve(ret);
    }

    @PluginMethod
    public void setLocale(PluginCall call) {
        String requested = call.getString("locale", LocaleHelper.FALLBACK_LOCALE);
        String normalized = LocaleHelper.normalize(requested);
        LocaleHelper.setLocale(getContext(), normalized);
        JSObject ret = new JSObject();
        ret.put("locale", normalized);
        call.resolve(ret);
    }
}
