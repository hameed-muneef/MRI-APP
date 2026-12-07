package com.alrabbaniyoon.app;

import android.os.Bundle;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        LocaleHelper.applySavedLocale(this);
        registerPlugin(SettingsOpenerPlugin.class);
        registerPlugin(BackgroundAudioPlugin.class);
        registerPlugin(CompassPlugin.class);
        registerPlugin(PlayBillingPlugin.class);
        registerPlugin(EntitlementStorePlugin.class);
        registerPlugin(LocalePlugin.class);
        registerPlugin(NativeLocationPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
