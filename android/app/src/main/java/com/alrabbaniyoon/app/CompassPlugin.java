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
        SensorManager.getRotationMatrixFromVector(rotationMatrix, event.values);

        // أعمدة R هي محاور الجهاز في إحداثيات الأرض (شرق، شمال، أعلى):
        // X يمين الشاشة، Y أعلى الشاشة، Z خارج الشاشة نحو وجه المستخدم.
        final double xe = rotationMatrix[0], ye = rotationMatrix[1], ze = rotationMatrix[2];
        final double xn = rotationMatrix[3], yn = rotationMatrix[4], zn = rotationMatrix[5];
        final double yu = rotationMatrix[7];

        // (1) ظهر الهاتف (-Z): هو الاتجاه الذي يُصوَّب إليه الجهاز عند الإمالة أو القيام.
        //     مستقل عن لفّ الهاتف حول محوره وعن دوران الشاشة، ولا يتلاشى إلا في الوضع المسطح تمامًا.
        final double aimEast = -ze;
        final double aimNorth = -zn;
        final double sinTilt = Math.hypot(ze, zn);

        // (2) أعلى واجهة المستخدم: الحافة العلوية للشاشة بعد تعويض دوران العرض.
        //     هذا هو المرجع الصحيح فقط عندما يكون الهاتف مسطحًا تقريبًا.
        double sX = 0.0, sY = 1.0;
        if (getActivity() != null && getActivity().getWindowManager() != null) {
            int rot = getActivity().getWindowManager().getDefaultDisplay().getRotation();
            double rotDeg = rot == android.view.Surface.ROTATION_90 ? 90.0
                    : rot == android.view.Surface.ROTATION_180 ? 180.0
                    : rot == android.view.Surface.ROTATION_270 ? 270.0 : 0.0;
            sX = Math.sin(Math.toRadians(rotDeg));
            sY = Math.cos(Math.toRadians(rotDeg));
        }
        final double topEast = xe * sX + ye * sY;
        final double topNorth = xn * sX + yn * sY;

        // (3) وزن ظهر الهاتف بين المرجعين: بوابتان متصلتان
        //     أ) الحافة العلوية تشير للأعلى (yu > 0): وضع "تصويب كالكاميرا". إذا كانت تشير للأسفل
        //        فالمستخدم يقرأ الشاشة، والمرجع هو الحافة العلوية، وإلا انقلب الاتجاه 180°.
        //     ب) مقدار الميل من الإسقاط الأفقي لظهر الهاتف نفسه (sinTilt): الوزن يصعد من 0 (≤25°)
        //        إلى 1 (≥45°). لأن المعيار هو إسقاط الظهر، لا يفشل التبديل عند إمساك مائل (لفّ)
        //        ولا عند دوران الشاشة، ولا توجد قفزة عند أي عتبة.
        final double topMag = Math.hypot(topEast, topNorth);
        double azimuthDeg;
        if (sinTilt < 1e-6) {
            azimuthDeg = topMag < 1e-6 ? -Math.toDegrees(Math.atan2(ye, yn))
                    : Math.toDegrees(Math.atan2(topEast, topNorth));
        } else {
            double backBearing = Math.toDegrees(Math.atan2(aimEast, aimNorth));
            if (topMag < 1e-6) {
                azimuthDeg = backBearing;
            } else {
                double topBearing = Math.toDegrees(Math.atan2(topEast, topNorth));
                double gate = yu / 0.3;
                if (gate < 0.0) gate = 0.0;
                else if (gate > 1.0) gate = 1.0;
                double ramp = (sinTilt - 0.423) / 0.284;
                if (ramp < 0.0) ramp = 0.0;
                else if (ramp > 1.0) ramp = 1.0;
                double w = gate * ramp;
                double delta = backBearing - topBearing;
                if (delta > 180.0) delta -= 360.0;
                if (delta < -180.0) delta += 360.0;
                azimuthDeg = topBearing + w * delta;
            }
        }
        azimuthDeg = ((azimuthDeg % 360.0) + 360.0) % 360.0;
        double trueHeading = ((azimuthDeg + declination) % 360.0 + 360.0) % 360.0;

        // الميل واللفّ للعرض فقط (الإطار الأصلي للجهاز، بلا remap)
        SensorManager.getOrientation(rotationMatrix, orientation);
        double pitch = Math.toDegrees(orientation[1]);
        double roll = Math.toDegrees(orientation[2]);

        JSObject data = new JSObject();
        data.put("heading", trueHeading);
        data.put("magneticHeading", azimuthDeg);
        data.put("pitch", pitch);
        data.put("roll", roll);
        data.put("accuracy", sensorAccuracy);
        notifyListeners("heading", data);
    }

    @Override
    public void onAccuracyChanged(Sensor sensor, int accuracy) {
        sensorAccuracy = accuracy;
    }
}
