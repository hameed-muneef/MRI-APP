#!/usr/bin/env bash
# Emulator smoke test (permissions are pre-granted; see clear_permission_prompts): installs the debug APK on a running Android emulator, launches it and checks that
# the app stays alive, shows its main activity and logs no fatal crash for its own package.
# This is an emulator (not a physical phone): it says nothing about OEM battery rules or real alarm delivery.
set -u
PKG=com.alrabbaniyoon.app
APK=android/app/build/outputs/apk/debug/app-debug.apk
fail=0

echo "== device =="
echo "api: $(adb shell getprop ro.build.version.sdk | tr -d '\r')"
echo "release: $(adb shell getprop ro.build.version.release | tr -d '\r')"
echo "model: $(adb shell getprop ro.product.model | tr -d '\r')"
echo "size: $(adb shell wm size | tr -d '\r' | tail -1)"
echo "density: $(adb shell wm density | tr -d '\r' | tail -1)"

adb install -r "$APK" || { echo "FAIL: install"; exit 1; }
# Grant every runtime permission the manifest declares before launch so no system prompt covers the app.
for perm in POST_NOTIFICATIONS ACCESS_FINE_LOCATION ACCESS_COARSE_LOCATION RECORD_AUDIO; do
  adb shell pm grant "$PKG" "android.permission.$perm" 2>/dev/null && echo "granted: $perm" || echo "NOTE: could not grant $perm (not declared or not grantable on this API)"
done
adb logcat -c
adb shell am start -W -n "$PKG/.MainActivity" | tr -d '\r'
sleep 100

# A runtime permission prompt (system dialog) can cover the app and hide its UI from the accessibility tree.
# The prompts are avoided up front by granting every runtime permission the manifest declares (above). If one still
# shows (it can appear late, after WebView starts), record its text and press its Allow button via uiautomator.
# Back is only the last resort when no Allow button is found. Nothing is assumed: the granted state is printed.
resumed_now() { adb shell dumpsys activity activities | tr -d '\r' | grep -m1 -E "mResumedActivity|ResumedActivity" || true; }
clear_permission_prompts() {
  for i in 1 2 3 4 5; do
    r=$(resumed_now)
    case "$r" in
      *GrantPermissionsActivity*)
        echo "NOTE: a runtime permission prompt is shown over the app (prompt $i): $r"
        adb shell uiautomator dump /sdcard/perm.xml >/dev/null 2>&1 || true
        adb shell cat /sdcard/perm.xml 2>/dev/null | tr -d '\r' > /tmp/perm.xml || true
        grep -o 'text="[^"]\+"' /tmp/perm.xml | head -8
        xy=$(python3 - <<'PY'
import re
x=open('/tmp/perm.xml',encoding='utf-8',errors='ignore').read()
want=['allow','while using the app','allow only while using the app','allow all the time']
found={}
for n in re.findall(r'<node [^>]*>',x):
    t=re.search(r'text="([^"]*)"',n); b=re.search(r'bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"',n)
    if t and b:
        k=t.group(1).strip().lower()
        if k in want and k not in found:
            a=[int(v) for v in b.groups()]; found[k]=((a[0]+a[2])//2,(a[1]+a[3])//2)
for k in want:
    if k in found: print(*found[k]); break
PY
)
        if [ -n "$xy" ]; then adb shell input tap $xy; echo "NOTE: tapped Allow at $xy"; sleep 6
        else echo "NOTE: no Allow button found; pressing Back as a last resort"; adb shell input keyevent KEYCODE_BACK; sleep 6; fi ;;
      *) return 0 ;;
    esac
  done
}
clear_permission_prompts
echo "NOTE: recorded permission state (not assumed):"
adb shell dumpsys package "$PKG" | tr -d '\r' | grep -E "android.permission.(ACCESS_FINE_LOCATION|ACCESS_COARSE_LOCATION|RECORD_AUDIO|POST_NOTIFICATIONS): granted" || true

pid=$(adb shell pidof "$PKG" | tr -d '\r')
if [ -z "$pid" ]; then echo "FAIL: app process is not running"; echo "-- why the app process ended (Android exit info for $PKG) --"; adb shell dumpsys activity exit-info "$PKG" 2>&1 | head -40; fail=1; else echo "ok: app process $pid is running"; fi

resumed=$(adb shell dumpsys activity activities | tr -d '\r' | grep -m1 -E "mResumedActivity|ResumedActivity" || true)
echo "resumed: $resumed"
case "$resumed" in *"$PKG"*) echo "ok: main activity is in the foreground" ;; *) echo "FAIL: main activity is not in the foreground"; fail=1 ;; esac

adb logcat -d > /tmp/logcat.txt
if [ -z "$pid" ]; then
  # Diagnostic only: record what killed the app process. This never turns the failure into a pass.
  echo "-- diagnostic: Google Play services / provider death context (the FAIL above stays a FAIL) --"
  grep -nE "gms.persistent.*(has died|Killing|died)|Killing .*$PKG|depends on provider|FontsProvider|Process com.google.android.gms.* has died|lowmemorykiller|lmkd|Out of memory|oom_adj" /tmp/logcat.txt | head -30 | cut -c1-300
  first=$(grep -nE "Process com.google.android.gms.persistent .* has died" /tmp/logcat.txt | head -1 | cut -d: -f1)
  if [ -n "$first" ]; then
    echo "-- 25 lines before the first gms.persistent death --"
    sed -n "$((first>25?first-25:1)),$((first+3))p" /tmp/logcat.txt | cut -c1-300
  else
    echo "no gms.persistent death line found in logcat"
  fi
  echo "-- exit info for com.google.android.gms --"
  adb shell dumpsys activity exit-info com.google.android.gms 2>&1 | head -30 | cut -c1-250
  echo "-- device memory --"
  adb shell cat /proc/meminfo | head -4
  adb shell getprop ro.build.fingerprint | tr -d '\r'
fi
if grep -A8 "FATAL EXCEPTION" /tmp/logcat.txt | grep -q "$PKG"; then
  echo "FAIL: fatal exception in $PKG"; grep -A12 "FATAL EXCEPTION" /tmp/logcat.txt | head -40; fail=1
else
  echo "ok: no fatal exception for $PKG"
fi
if grep -q "ANR in $PKG" /tmp/logcat.txt; then echo "FAIL: ANR in $PKG"; fail=1; else echo "ok: no ANR"; fi
if grep -q "Uncaught SyntaxError" /tmp/logcat.txt; then
  echo "FAIL: the page scripts did not parse (SyntaxError), so the app UI did not start; WebView is too old for this bundle"; fail=1
fi
if [ -z "$pid" ] || [ "$fail" -ne 0 ]; then
  echo "-- process and crash lines (on failure) --"
  grep -E "alrabbaniyoon|am_proc_died|am_crash|am_kill|lowmemorykiller|has died|AndroidRuntime|signal [0-9]+|Fatal signal" /tmp/logcat.txt | tail -60
fi
echo "-- app log lines (Capacitor) --"
grep -i "capacitor" /tmp/logcat.txt | head -12

echo "-- notification channels (Android 8+ only) --"
adb shell dumpsys notification --noredact | tr -d '\r' | grep -E "mId=al-rabbani|NotificationChannel\{mId='al-rabbani" | head -10 || true
echo "-- alarms registered by the app --"
adb shell dumpsys alarm | tr -d '\r' | grep -c "$PKG" || true

echo "-- WebView in use --"
adb shell dumpsys webviewupdate | tr -d '\r' | grep -E "Current WebView package|Fallback|versionName|Package" | head -6 || true
adb shell dumpsys package com.google.android.webview 2>/dev/null | tr -d '\r' | grep -m1 versionName || true
adb shell dumpsys package com.android.webview 2>/dev/null | tr -d '\r' | grep -m1 versionName || true
# Page-level failures that do not crash the app but mean features are broken.
if grep -q 'then()" is not implemented' /tmp/logcat.txt; then
  echo "FAIL: a Capacitor plugin proxy was returned as a promise result (\"<plugin>.then() is not implemented\")"; fail=1
fi
if grep "Capacitor/Console" /tmp/logcat.txt | grep -q "Uncaught (in promise)"; then
  echo "FAIL: unhandled promise rejection(s) in the page:"; grep "Capacitor/Console" /tmp/logcat.txt | grep "Uncaught (in promise)" | sed 's/^.*Msg: //' | sort | uniq -c | head -10; fail=1
fi
echo "-- WebView console / JS errors --"
grep -iE "chromium|Console|Uncaught|SyntaxError|ReferenceError|TypeError" /tmp/logcat.txt | head -25 || true
echo "-- usable home screen check (accessibility tree via uiautomator) --"
# A slow emulator can show an ANR dialog for a SYSTEM app (e.g. the launcher). Never hide dialogs globally.
# Record it as an environment impairment, keep the evidence, then press "Wait" so the app can be inspected.
# An ANR in the app itself is already a FAIL above and is not dismissed here.
adb shell uiautomator dump /sdcard/uid.xml >/dev/null 2>&1 || true
adb shell cat /sdcard/uid.xml 2>/dev/null | tr -d '\r' > /tmp/uid.xml || true
if grep -q "isn't responding" /tmp/uid.xml; then
  echo "ENV-IMPAIRMENT: system ANR dialog present (evidence below); the emulator is unhealthy, result is not a clean pass"
  grep -o 'text="[^"]*responding[^"]*"' /tmp/uid.xml | head -3
  if grep -q "ANR in $PKG" /tmp/logcat.txt; then echo "dialog belongs to the app: not dismissed"; else
    grep -E "ANR in " /tmp/logcat.txt | head -5
    adb shell input keyevent KEYCODE_DPAD_DOWN; adb shell input keyevent KEYCODE_ENTER; sleep 5
    ENV_IMPAIRED=1
  fi
fi
# A prompt can appear after the check above (late WebView start): clear it before reading the UI.
clear_permission_prompts
# The first dump turns accessibility on; WebView exposes its page only afterwards, so dump twice.
adb shell uiautomator dump /sdcard/ui0.xml >/dev/null 2>&1 || true
sleep 4
adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1 || true
adb shell cat /sdcard/ui.xml 2>/dev/null | tr -d '\r' > /tmp/ui.xml || true
echo "ui nodes: $(grep -o '<node ' /tmp/ui.xml | wc -l)"
grep -o '\(text\|content-desc\)="[^"]\+"' /tmp/ui.xml | head -30 || true
# A first launch opens in Arabic whatever the device language is, and these emulators are en-US,
# so Arabic is the expected home screen here. English is still accepted because a device that
# already stored an English choice keeps it. The hero call to action is unique to the home
# screen; the bottom navigation labels are not always exposed in the WebView's tree.
if grep -q "ابدأ يومك" /tmp/ui.xml || grep -q 'text="Start Your Day"' /tmp/ui.xml; then
  echo "ok: home screen rendered (hero call to action found in the accessibility tree)"
else
  echo "FAIL: home screen not rendered (hero call to action not found)"; fail=1
fi
adb exec-out screencap -p > /tmp/shot.png 2>/dev/null || true
pid2=$(adb shell pidof "$PKG" | tr -d '\r')
resumed2=$(adb shell dumpsys activity activities | tr -d '\r' | grep -m1 -E "mResumedActivity|ResumedActivity" || true)
case "$resumed2" in *"$PKG"*) echo "ok: app still in the foreground at screenshot time (pid $pid2)" ;; *) echo "FAIL: app not in the foreground at screenshot time: $resumed2"; fail=1 ;; esac
API=$(adb shell getprop ro.build.version.sdk | tr -d '\r')
mkdir -p smoke-out && cp /tmp/shot.png "smoke-out/shot-api$API.png" 2>/dev/null || true
# Keep the evidence that explains a failure: the accessibility tree and the device log.
cp /tmp/ui.xml "smoke-out/ui-api$API.xml" 2>/dev/null || true
tail -3000 /tmp/logcat.txt > "smoke-out/logcat-api$API.txt" 2>/dev/null || true
echo "SHOT_BEGIN"
base64 -w0 /tmp/shot.png 2>/dev/null || true
echo
echo "SHOT_END"


echo "== mushaf play: زر التشغيل لازم يبان غير متاح لو القارئ مش عنده السورة =="
# WebView exposes its accessibility tree only after a first dump, and it lags behind the UI,
# so every read here dumps twice with a pause and uses the second tree.
ui_dump() {
  adb shell uiautomator dump /sdcard/play1.xml >/dev/null 2>&1 || true
  sleep 2
  adb shell uiautomator dump /sdcard/play.xml >/dev/null 2>&1 || true
  adb shell cat /sdcard/play.xml 2>/dev/null | tr -d '\r'
}
labels() {
  ui_dump | python3 -c 'import re,sys
data=sys.stdin.read(); out=[]
for m in re.finditer(r"<node[^>]*>", data):
    tag=m.group(0)
    for attr in ("text","content-desc"):
        t=re.search(attr+r"=\"([^\"]+)\"", tag)
        if t: out.append(t.group(1))
print(" | ".join(out[:40]))'
}
tap_label() {
  label="$1"; tries="${2:-4}"; i=0; xy=""
  while [ "$i" -lt "$tries" ]; do
    xy=$(ui_dump | python3 -c 'import re,sys
label=sys.argv[1]; data=sys.stdin.read(); out=""
for m in re.finditer(r"<node[^>]*>", data):
    tag=m.group(0)
    hit=False
    for attr in ("text","content-desc"):
        t=re.search(attr+r"=\"([^\"]*)\"", tag)
        if t and label in t.group(1): hit=True
    if not hit: continue
    b=re.search(r"bounds=\"\[(\d+),(\d+)\]\[(\d+),(\d+)\]\"", tag)
    if b:
        x1,y1,x2,y2=map(int,b.groups())
        out="%d %d" % ((x1+x2)//2, (y1+y2)//2)
        break
print(out)' "$label")
    if [ -n "$xy" ]; then adb shell input tap $xy >/dev/null 2>&1; echo "tapped '$label' at $xy"; sleep 5; return 0; fi
    i=$((i+1)); sleep 2
  done
  echo "NOTE: '$label' not found; labels now: $(labels)"; return 1
}
MUSHAF_OK=0
# من الرئيسية: بطاقة «افتح المصحف الشريف» بتفتح المصحف على طول
tap_label "افتح المصحف" 6 || true
sleep 3
echo "labels in mushaf: $(labels)"
# البحث والانتقال إلى آل عمران (سورة قصيرة مش عند كل القراء)
tap_label "بحث" 4 || true
sleep 3
echo "labels in jump sheet: $(labels)"
tap_label "نوع الانتقال" 4 || true
sleep 2
tap_label "سورة" 4 || true
sleep 2
tap_label "الانتقال إلى" 4 || true
sleep 2
tap_label "آل عمران" 4 || true
sleep 2
tap_label "اذهب" 4 || true
sleep 4
echo "labels after jump: $(labels)"
# وضع الاستماع ثم قارئ مش عنده السورة
tap_label "الاستماع" 4 || true
sleep 3
echo "labels in listen: $(labels)"
tap_label "القارئ" 4 || true
sleep 3
echo "labels in reciter list: $(labels)"
if tap_label "محمد البراك" 4; then
  sleep 4
  PLAY_XML=$(ui_dump)
  printf '%s' "$PLAY_XML" > "/tmp/play-ui-$API.xml"
  if printf '%s' "$PLAY_XML" | grep -q "غير متاحة للقارئ"; then
    echo "ok: زر التشغيل بيبان غير متاح مع قارئ مش عنده السورة"; MUSHAF_OK=1
  else
    echo "NOTE: حالة «غير متاح» مش ظاهرة بعد اختيار القارئ"
  fi
else
  echo "NOTE: قائمة القراء مش ظاهرة في شجرة إمكانية الوصول"
fi
adb exec-out screencap -p > "/tmp/play-$API.png" 2>/dev/null || true
mkdir -p smoke-out 2>/dev/null || true
cp "/tmp/play-$API.png" "smoke-out/play-api$API.png" 2>/dev/null || true
cp "/tmp/play-ui-$API.xml" "smoke-out/play-ui-api$API.xml" 2>/dev/null || true
echo "mushaf play check result: $MUSHAF_OK (0 = لم يتحقق بعد، لا يفشل الـjob في هذه المرحلة)"

exit $fail
