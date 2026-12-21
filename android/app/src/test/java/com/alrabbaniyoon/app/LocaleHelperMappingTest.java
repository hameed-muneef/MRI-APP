package com.alrabbaniyoon.app;

import static org.junit.Assert.assertEquals;

import org.junit.Test;

/** Language resolution rule, tested without an Android runtime. */
public class LocaleHelperMappingTest {

    @Test
    public void arabicDeviceLanguagesMapToArabic() {
        assertEquals("ar", LocaleHelper.fromDeviceTag("ar"));
        assertEquals("ar", LocaleHelper.fromDeviceTag("ar-EG"));
        assertEquals("ar", LocaleHelper.fromDeviceTag("AR_sa"));
    }

    @Test
    public void everyOtherDeviceLanguageMapsToEnglish() {
        assertEquals("en", LocaleHelper.fromDeviceTag("en-US"));
        assertEquals("en", LocaleHelper.fromDeviceTag("fr-FR"));
        assertEquals("en", LocaleHelper.fromDeviceTag("ur-PK"));
        assertEquals("en", LocaleHelper.fromDeviceTag(""));
        assertEquals("en", LocaleHelper.fromDeviceTag(null));
    }

    @Test
    public void storedChoicesKeepTheirTwoLanguageNormalisation() {
        assertEquals("ar", LocaleHelper.normalize("ar"));
        assertEquals("ar", LocaleHelper.normalize("ar-EG"));
        assertEquals("en", LocaleHelper.normalize("en"));
        assertEquals("en", LocaleHelper.normalize("en-GB"));
        assertEquals("en", LocaleHelper.normalize(null));
    }
}
