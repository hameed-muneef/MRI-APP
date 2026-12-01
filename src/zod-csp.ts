// Zod 4 يبني مدققات الكائنات بـnew Function. تحت CSP صارم (بلا 'unsafe-eval')
// يرفض المتصفح التوليد ويُسجَّل securitypolicyviolation، ويرمي Zod الاستثناء ثم
// يبتلعه. jitless يوقف التوليد من أصله ويستخدم المسار المفسَّر.
// يُستورد هذا الملف أولًا في main.tsx حتى يسبق بناء أي مخطط في بقية الوحدات.
import {z} from 'zod';

z.config({jitless: true});
