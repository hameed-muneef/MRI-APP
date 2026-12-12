package com.alrabbaniyoon.app;

import android.content.Context;
import android.hardware.GeomagneticField;
import android.hardware.Sensor;
import android.hardware.SensorEvent;
import android.hardware.SensorEventListener;
import android.hardware.SensorManager;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "NativeCompass")
public class CompassPlugin extends Plugin implements SensorEventListener {

    private SensorManager sensorManager;
    private Sensor rotationSensor;
    private boolean running = false;
    private double declination = 0.0;
    private final float[] rotationMatrix = new float[9];
    private final float[] orientation = new float[3];
    private volatile int sensorAccuracy = SensorManager.SENSOR_STATUS_ACCURACY_HIGH;
    /** تقدير المنصة لدقة الاتجاه من values[4] بالراديان، أو -1 إذا لم يوفّره المستشعر. */
    private volatile float headingAccuracyRad = -1f;

    @Override
    public void load() {
        Context ctx = getContext();
        if (ctx == null) return;
        sensorManager = (SensorManager) ctx.getSystemService(Context.SENSOR_SERVICE);
        if (sensorManager != null) {
            rotationSensor = sensorManager.getDefaultSensor(Sensor.TYPE_ROTATION_VECTOR);
            if (rotationSensor == null) {
                rotationSensor = sensorManager.getDefaultSensor(Sensor.TYPE_GEOMAGNETIC_ROTATION_VECTOR);
            }
        }
    }

    @Override
    protected void handleOnDestroy() {
        if (running && sensorManager != null) {
            sensorManager.unregisterListener(this);
            running = false;
        }
        super.handleOnDestroy();
    }

    @PluginMethod
    public void isAvailable(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("available", rotationSensor != null);
        call.resolve(ret);
    }

    @PluginMethod
    public void setDeclination(PluginCall call) {
        double lat = call.getDouble("latitude", 0.0);
        double lon = call.getDouble("longitude", 0.0);
        double alt = call.getDouble("altitude", 0.0);
        try {
            GeomagneticField field = new GeomagneticField((float) lat, (float) lon, (float) alt, System.currentTimeMillis());
            declination = field.getDeclination();
        } catch (Exception e) {
            declination = 0.0;
        }
        JSObject ret = new JSObject();
        ret.put("declination", declination);
        call.resolve(ret);
    }

    @PluginMethod
    public void start(PluginCall call) {
        if (sensorManager == null || rotationSensor == null) {
            call.reject("no-sensor");
            return;
        }
        if (!running) {
            sensorManager.registerListener(this, rotationSensor, SensorManager.SENSOR_DELAY_UI);
            running = true;
        }
        call.resolve();
    }

    @PluginMethod
    public void stop(PluginCall call) {
        if (running && sensorManager != null) {
            sensorManager.unregisterListener(this);
            running = false;
        }
        call.resolve();
    }

    @Override
    public void onSensorChanged(SensorEvent event) {
        int type = event.sensor.getType();
        if (type != Sensor.TYPE_ROTATION_VECTOR && type != Sensor.TYPE_GEOMAGNETIC_ROTATION_VECTOR) {
            return;
        }
        if (event.accuracy >= 0) {
            sensorAccuracy = event.accuracy;
        }
        // values[4] = تقدير دقة الاتجاه بالراديان (Android 18+، وغالبًا -1 إن لم يكن معروفًا).
        // SENSOR_STATUS وحده يبقى «عاليًا» على أجهزة كثيرة حتى مع انحراف فعلي، فهذا تقدير أدق للعرض.
        if (event.values.length > 4 && event.values[4] >= 0f) {
            headingAccuracyRad = event.values[4];
        }
        SensorManager.getRotationMatrixFromVector(rotationMatrix, event.values);

        // دوران الشاشة الحالي: 0 / 90 / 180 / 270.
        int screenRotationDeg = 0;
        if (getActivity() != null) {
            android.view.Display display = null;
            if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.R) {
                display = getActivity().getDisplay();
            } else if (getActivity().getWindowManager() != null) {
                @SuppressWarnings("deprecation")
                android.view.Display legacyDisplay = getActivity().getWindowManager().getDefaultDisplay();
                display = legacyDisplay;
            }
            if (display != null) {
                int rot = display.getRotation();
                screenRotationDeg = rot == android.view.Surface.ROTATION_90 ? 90
                        : rot == android.view.Surface.ROTATION_180 ? 180
                        : rot == android.view.Surface.ROTATION_270 ? 270 : 0;
            }
        }

        // الاتجاه من مصفوفة الدوران: الخوارزمية في CompassMath (مختبرة في CompassMathTest)،
        // وهي نفس منطق src/lib/compass-math.ts: محور التصويب ينتقل من الحافة العلوية والهاتف مسطح
        // إلى ظهر الهاتف والهاتف مرفوع، فلا يتغيّر الاتجاه عند لفّ الهاتف حول محوره بعد رفعه.
        final double magneticHeading = CompassMath.magneticHeadingDegrees(rotationMatrix, screenRotationDeg);
        final double trueHeading = CompassMath.trueHeadingDegrees(rotationMatrix, screenRotationDeg, declination);

        // الميل واللفّ للعرض فقط (الإطار الأصلي للجهاز، بلا remap)
        SensorManager.getOrientation(rotationMatrix, orientation);
        double pitch = Math.toDegrees(orientation[1]);
        double roll = Math.toDegrees(orientation[2]);

        JSObject data = new JSObject();
        data.put("heading", trueHeading);
        data.put("magneticHeading", magneticHeading);
        data.put("pitch", pitch);
        data.put("roll", roll);
        data.put("accuracy", sensorAccuracy);
        data.put("accuracyRad", headingAccuracyRad);
        notifyListeners("heading", data);
    }

    @Override
    public void onAccuracyChanged(Sensor sensor, int accuracy) {
        sensorAccuracy = accuracy;
    }
}
