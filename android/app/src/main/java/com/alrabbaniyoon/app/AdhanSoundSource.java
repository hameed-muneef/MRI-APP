package com.alrabbaniyoon.app;

/**
 * قرار نقي: من أين يُقرأ صوت الأذان؟
 *
 * قناة الإشعار في أندرويد تُثبَّت على صوتها لحظة إنشائها، فإن أُنشئت بلا صوت بقيت صامتة إلى الأبد
 * ولا يمكن إصلاحها إلا بحذف القناة. لذلك لا تُنشأ قناة إلا وصوتها موجود: مضمَّن في res/raw أو
 * ملف منزَّل في مجلد التطبيق. وإلا فلا قناة، ويُرفض الاختيار برسالة.
 */
public final class AdhanSoundSource {

    public enum Kind { RAW, FILE, NONE }

    private AdhanSoundSource() {}

    public static Kind of(boolean bundledRaw, boolean downloadedFile) {
        if (bundledRaw) return Kind.RAW;
        if (downloadedFile) return Kind.FILE;
        return Kind.NONE;
    }

    public static boolean hasSound(Kind kind) {
        return kind != null && kind != Kind.NONE;
    }
}
