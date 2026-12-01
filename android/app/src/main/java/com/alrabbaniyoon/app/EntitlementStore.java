package com.alrabbaniyoon.app;

import android.content.Context;
import android.content.SharedPreferences;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;

import org.json.JSONObject;

import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import java.util.UUID;

import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.Mac;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

/**
 * تخزين الصلاحية مشفّرًا بمفتاح داخل Android Keystore (لا يخرج منه)، مع HMAC لكشف أي تعديل يدوي
 * على الملف. الفشل في فك التشفير أو في مطابقة HMAC يعني «معدّل» ⇒ لا وصول.
 */
public final class EntitlementStore {

    private static final String PREFS = "rb_entitlement_secure";
    private static final String PREFS_INSTALL = "rb_entitlement_install";
    private static final String KEY_PAYLOAD = "payload";
    private static final String KEY_MAC = "mac";
    private static final String KEY_INSTALL = "install_id";
    private static final String KEYSTORE = "AndroidKeyStore";
    private static final String AES_ALIAS = "rb_entitlement_aes";
    private static final String HMAC_ALIAS = "rb_entitlement_hmac";
    private static final int GCM_TAG_BITS = 128;
    private static final int GCM_IV_BYTES = 12;

    public static final class Loaded {
        public final EntitlementRecord record;
        public final boolean tampered;

        public Loaded(EntitlementRecord record, boolean tampered) {
            this.record = record;
            this.tampered = tampered;
        }
    }

    private EntitlementStore() {
    }

    private static SharedPreferences prefs(Context context) {
        return context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    /** معرّف تثبيت ثابت لهذا الجهاز/التطبيق، يُربط به الاستحقاق فلا يُنسخ إلى جهاز آخر. */
    public static synchronized String installId(Context context) {
        SharedPreferences prefs = context.getSharedPreferences(PREFS_INSTALL, Context.MODE_PRIVATE);
        String id = prefs.getString(KEY_INSTALL, null);
        if (id != null && !id.isEmpty()) return id;
        id = UUID.randomUUID().toString();
        prefs.edit().putString(KEY_INSTALL, id).apply();
        return id;
    }

    public static synchronized void save(Context context, EntitlementRecord record) {
        if (record == null) return;
        try {
            byte[] plain = record.toJson().toString().getBytes(StandardCharsets.UTF_8);
            byte[] mac = hmac(plain);
            byte[] sealed = encrypt(plain);
            prefs(context).edit()
                .putString(KEY_PAYLOAD, Base64.encodeToString(sealed, Base64.NO_WRAP))
                .putString(KEY_MAC, Base64.encodeToString(mac, Base64.NO_WRAP))
                .apply();
        } catch (Exception e) {
            // فشل التشفير يعني عدم تخزين أي شيء: لا وصول غير محمي.
        }
    }

    public static synchronized Loaded load(Context context) {
        String payload = prefs(context).getString(KEY_PAYLOAD, null);
        String mac = prefs(context).getString(KEY_MAC, null);
        if (payload == null || mac == null) return new Loaded(null, false);
        try {
            byte[] sealed = Base64.decode(payload, Base64.NO_WRAP);
            byte[] expected = Base64.decode(mac, Base64.NO_WRAP);
            byte[] plain = decrypt(sealed);
            if (!constantTimeEquals(expected, hmac(plain))) return new Loaded(null, true);
            JSONObject json = new JSONObject(new String(plain, StandardCharsets.UTF_8));
            return new Loaded(EntitlementRecord.fromJson(json), false);
        } catch (Exception e) {
            return new Loaded(null, true);
        }
    }

    public static synchronized void clear(Context context) {
        prefs(context).edit().remove(KEY_PAYLOAD).remove(KEY_MAC).apply();
    }

    private static boolean constantTimeEquals(byte[] a, byte[] b) {
        if (a == null || b == null || a.length != b.length) return false;
        int diff = 0;
        for (int i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
        return diff == 0;
    }

    private static byte[] encrypt(byte[] plain) throws Exception {
        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.ENCRYPT_MODE, aesKey());
        byte[] iv = cipher.getIV();
        byte[] body = cipher.doFinal(plain);
        byte[] out = new byte[1 + iv.length + body.length];
        out[0] = (byte) iv.length;
        System.arraycopy(iv, 0, out, 1, iv.length);
        System.arraycopy(body, 0, out, 1 + iv.length, body.length);
        return out;
    }

    private static byte[] decrypt(byte[] sealed) throws Exception {
        if (sealed.length < 1 + GCM_IV_BYTES) throw new IllegalArgumentException("short_payload");
        int ivLength = sealed[0] & 0xFF;
        if (ivLength <= 0 || ivLength > 16 || sealed.length < 1 + ivLength) throw new IllegalArgumentException("bad_iv");
        byte[] iv = new byte[ivLength];
        System.arraycopy(sealed, 1, iv, 0, ivLength);
        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.DECRYPT_MODE, aesKey(), new GCMParameterSpec(GCM_TAG_BITS, iv));
        return cipher.doFinal(sealed, 1 + ivLength, sealed.length - 1 - ivLength);
    }

    private static SecretKey aesKey() throws Exception {
        KeyStore keyStore = KeyStore.getInstance(KEYSTORE);
        keyStore.load(null);
        java.security.Key existing = keyStore.getKey(AES_ALIAS, null);
        if (existing instanceof SecretKey) return (SecretKey) existing;
        KeyGenerator generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, KEYSTORE);
        generator.init(new KeyGenParameterSpec.Builder(AES_ALIAS,
                KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
            .setKeySize(256)
            .build());
        return generator.generateKey();
    }

    private static SecretKey hmacKey() throws Exception {
        KeyStore keyStore = KeyStore.getInstance(KEYSTORE);
        keyStore.load(null);
        java.security.Key existing = keyStore.getKey(HMAC_ALIAS, null);
        if (existing instanceof SecretKey) return (SecretKey) existing;
        KeyGenerator generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_HMAC_SHA256, KEYSTORE);
        generator.init(new KeyGenParameterSpec.Builder(HMAC_ALIAS,
                KeyProperties.PURPOSE_SIGN | KeyProperties.PURPOSE_VERIFY)
            .build());
        return generator.generateKey();
    }

    private static byte[] hmac(byte[] data) throws Exception {
        Mac mac = Mac.getInstance("HmacSHA256");
        mac.init(hmacKey());
        return mac.doFinal(data);
    }
}
