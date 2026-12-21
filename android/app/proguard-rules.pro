# Add project specific ProGuard rules here.
# You can control the set of applied configuration files using the
# proguardFiles setting in build.gradle.
#
# For more details, see
#   http://developer.android.com/guide/developing/tools/proguard.html

# ── PR-18: قواعد الاحتفاظ لبناء الإصدار المُصغَّر ──────────────────────────────
# Capacitor يشحن قواعده بنفسه (consumerProguardFiles في AAR الخاص به)، وهذه
# إضافات لما لا يغطيه: جسر WebView، وواجهة الفوترة، وسمات التتبع.

# جسر JS ← Java: الاسم مقروء من native-bridge.js ولا يمكن تغييره.
-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}

# التعليقات التوضيحية تُقرأ في وقت التشغيل (PluginHandle يبحث عن PluginMethod).
-keepattributes *Annotation*
-keepattributes SourceFile,LineNumberTable
-renamesourcefileattribute SourceFile

# Capacitor v2/v3 plugins القديمة (احتياط إن أُضيف plugin قديم لاحقًا).
-keep @com.getcapacitor.NativePlugin public class * {
  @com.getcapacitor.PluginMethod public <methods>;
}

# مكتبة الفوترة: تُستدعى أصنافها من Play Billing عبر AIDL والـmanifest،
# وإبقاء حزمة الـapi كاملة يحمي نماذج Purchase/BillingResult من الحذف.
-keep class com.android.billingclient.api.** { *; }
-keep class com.android.billingclient.api.BillingClientImpl { *; }

# خدماتنا الأصلية تُنادى من الـmanifest (تُبقى تلقائيًا)، لكن الأصناف المساعدة
# تُستخدم داخل try/catch فلا تُحذف حتى لو بدت غير مستعملة.
-keep class com.alrabbaniyoon.app.AppIntegrity { *; }
