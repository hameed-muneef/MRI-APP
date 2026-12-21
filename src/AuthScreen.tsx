import {useState,type FormEvent} from 'react';
import {ArrowLeft,ArrowRight,Eye,EyeOff,LockKeyhole,Mail,ShieldCheck,UserRound} from 'lucide-react';
import {authClient} from './auth';
import CountrySelector from './CountrySelector';
import {useLocale} from './i18n/locale';
import './auth.css';

function authMessage(err:unknown,fallback:string,isEn:boolean){
  const text=err instanceof Error?err.message:'';
  if(!text)return fallback;
  if(/invalid login credentials/i.test(text))return isEn?'Incorrect email or password.':'البريد أو كلمة المرور غير صحيحة.';
  if(/email not confirmed/i.test(text))return isEn?'Your email is not confirmed yet. Open the confirmation email in your inbox.':'لم يتم تأكيد بريدك بعد. افتح رسالة التأكيد في بريدك.';
  if(/rate limit|security purposes|too many/i.test(text))return isEn?'Too many attempts. Please wait a minute and try again.':'محاولات كثيرة. انتظر دقيقة ثم حاول مرة أخرى.';
  if(/same as the old|different from the old/i.test(text))return isEn?'Please choose a password different from your current one.':'اختر كلمة مرور مختلفة عن الحالية.';
  if(/password should be|weak password/i.test(text))return isEn?'Password is too weak. Use at least 6 characters.':'كلمة المرور ضعيفة. استخدم ستة أحرف على الأقل.';
  if(/sending (recovery|confirmation)? ?email|error sending/i.test(text))return isEn?'Could not send email right now. Please try again later.':'تعذّر إرسال الرسالة الآن. حاول لاحقًا.';
  if(/expired|invalid.*(token|link)|otp/i.test(text))return isEn?'Link is invalid or expired. Please request a new one.':'الرابط غير صالح أو انتهت صلاحيته. اطلب رابطًا جديدًا.';
  if(isEn)return /[\u0600-\u06FF]/.test(text)?fallback:text;
  return /[\u0600-\u06FF]/.test(text)?text:fallback;
}

export default function AuthScreen({admin=false,reset=false}:{admin?:boolean;reset?:boolean}){
  const isEn=useLocale()==='en';
  const [mode,setMode]=useState<'login'|'register'>(admin?'login':'register');
  const [forgot,setForgot]=useState(false);
  const [email,setEmail]=useState('');
  const [password,setPassword]=useState('');
  const [confirm,setConfirm]=useState('');
  const [firstName,setFirstName]=useState('');
  const [lastName,setLastName]=useState('');
  const [country,setCountry]=useState('');
  const [visible,setVisible]=useState(false);
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState('');
  const [error,setError]=useState('');
  const switchMode=(next:'login'|'register')=>{setMode(next);setError('');setMessage('');setPassword('');setConfirm('')};
  async function submit(event:FormEvent){
    event.preventDefault();setError('');setMessage('');
    if(!authClient){setError(isEn?'Authentication service is currently unavailable. Please try again later.':'خدمة المصادقة غير متاحة حاليًا. يرجى المحاولة لاحقًا.');return}
    if(reset){
      if(password!==confirm){setError(isEn?'Passwords do not match.':'كلمتا المرور غير متطابقتين.');return}
      setBusy(true);
      try{
        const {data:{session}}=await authClient.auth.getSession();
        if(!session)throw new Error(isEn?'Recovery link is invalid or expired. Please request a new one.':'رابط الاستعادة غير صالح أو انتهت صلاحيته. اطلب رابطًا جديدًا.');
        const {error}=await authClient.auth.updateUser({password});
        if(error)throw error;
        await authClient.auth.signOut();
        setMessage(isEn?'Password updated. You can now sign in with your new password.':'تم تغيير كلمة المرور. يمكنك الآن تسجيل الدخول بكلمة المرور الجديدة.');
        setPassword('');setConfirm('');
      }catch(err){setError(authMessage(err,isEn?'Could not update password. Please try again.':'تعذّر تغيير كلمة المرور. حاول مرة أخرى.',isEn))}finally{setBusy(false)}
      return;
    }
    if(forgot){
      setBusy(true);
      try{
        const returnTo=admin?'admin':'home';
        const {error}=await authClient.auth.resetPasswordForEmail(email.trim(),{redirectTo:`${window.location.origin}/reset-password?returnTo=${returnTo}`});
        if(error)throw error;
        setMessage(isEn?'If an account is linked to this email, you will receive a password reset link.':'إذا كان البريد مرتبطًا بحساب، ستصلك رسالة تحتوي على رابط تغيير كلمة المرور.');
      }catch(err){setError(authMessage(err,isEn?'Could not send reset link. Please try again.':'تعذّر إرسال رابط الاستعادة. حاول مرة أخرى.',isEn))}finally{setBusy(false)}
      return;
    }
    if(admin&&mode!=='login'){setError(isEn?'Use an authorized administrator account to sign in.':'استخدم حسابًا إداريًا معتمدًا لتسجيل الدخول.');return}
    if(mode==='register'&&password!==confirm){setError(isEn?'Passwords do not match.':'كلمتا المرور غير متطابقتين.');return}
    if(mode==='register'){
      const first=firstName.trim(), last=lastName.trim();
      if(!first||!last){setError(isEn?'First name and last name are required.':'الاسم الأول والاسم الأخير مطلوبان.');return}
      if(!country){setError(isEn?'Please select your country from the list.':'اختر بلدك من قائمة البلدان.');return}
    }
    setBusy(true);
    try{
      if(mode==='register'){
        const {data,error}=await authClient.auth.signUp({email:email.trim(),password,options:{emailRedirectTo:window.location.origin+(admin?'/admin':'/'),data:{first_name:firstName.trim(),last_name:lastName.trim(),country}}});
        if(error)throw error;
        try{sessionStorage.setItem('rabbani-profile-draft',JSON.stringify({firstName:firstName.trim(),lastName:lastName.trim(),country}))}catch{}
        if(!data.session)setMessage(admin
          ?(isEn?'Open the confirmation email in your inbox, then return to /admin to sign in.':'افتح رسالة التأكيد في بريدك، ثم عُد إلى صفحة /admin لتسجيل الدخول بصلاحية المشرف.')
          :(isEn?'A confirmation email has been sent to your inbox. Open it to activate your account, then sign in.':'تم إرسال رسالة تأكيد إلى بريدك الإلكتروني. افتحها لتفعيل حسابك ثم سجّل الدخول، وسنكمل ملفك الشخصي مباشرة.'));
      }else{
        const {error}=await authClient.auth.signInWithPassword({email:email.trim(),password});
        if(error)throw error;
      }
    }catch(err){setError(authMessage(err,isEn?'Could not complete the request. Please try again.':'تعذّر إكمال العملية. حاول مرة أخرى.',isEn))}finally{setBusy(false)}
  }
  return <main className="auth-page">
    <div className="auth-shell">
      <section className="auth-form-side" aria-labelledby="auth-title">
        <div className="auth-logo"><span><img src="/brand/book-mark.svg" alt=""/></span><div><strong dir="rtl" lang="ar" data-no-translate="true">الرَّبَّانِيُّون</strong><small>{admin?(isEn?'Platform Admin Portal':'بوابة إدارة المنصة'):(isEn?'Guided by the Quran & Sunnah':'على هدي الكتاب والسنة')}</small></div></div>
        <div className="auth-form-wrap">
          {admin&&<nav className="auth-role-switch" aria-label={isEn?'Select interface':'اختيار الواجهة'}><a href="/">{isEn?'User App':'واجهة المستخدم'}</a><a href="/admin" aria-current="page">{isEn?'Admin Sign In':'دخول المشرف'}</a></nav>}
          <span className="auth-eyebrow">{reset?(isEn?'Account Recovery':'استعادة الحساب'):admin?(isEn?'Admin Access':'مدخل المشرفين'):(isEn?'Your Journey Begins Here':'مسيرتك تبدأ هنا')}</span>
          <h1 id="auth-title">{reset?(isEn?'Set a New Password':'تعيين كلمة مرور جديدة'):forgot?(isEn?'Forgot Password?':'نسيت كلمة المرور؟'):admin?(isEn?'Admin Sign In':'دخول المشرف'):mode==='register'?(isEn?'Create Your Account':'أنشئ حسابك'):(isEn?'Welcome Back':'مرحبًا بعودتك')}</h1>
          <p className="auth-lead">{reset?(isEn?'Choose a new password for your account.':'اختر كلمة مرور جديدة لحسابك.'):forgot?(isEn?'Enter your account email and we will send you a password reset link.':'أدخل بريد حسابك وسنرسل إليك رابطًا لتغيير كلمة المرور.'):admin?(isEn?'Sign in with your authorized admin email. Access activates after verification.':'سجّل بالبريد المخصص للإدارة. تُفعّل الصلاحية بعد تأكيد البريد والتحقق من اعتماده.'):mode==='register'?(isEn?'A small step today leaves a lasting impact every day.':'خطوة صغيرة اليوم، وأثر يبقى معك كل يوم.'):(isEn?'Continue your journey in beneficial knowledge and righteous action.':'أكمل ما بدأت، وتابع خطواتك في العلم والعمل.')}</p>
          {!admin&&!forgot&&!reset&&<div className="auth-tabs" role="group" aria-label={isEn?'Authentication mode':'طريقة الدخول'}><button type="button" className={mode==='register'?'selected':''} aria-pressed={mode==='register'} onClick={()=>switchMode('register')}>{isEn?'Create Account':'إنشاء حساب'}</button><button type="button" className={mode==='login'?'selected':''} aria-pressed={mode==='login'} onClick={()=>switchMode('login')}>{isEn?'Sign In':'تسجيل الدخول'}</button></div>}
          <form className="auth-form" onSubmit={submit}>
            {mode==='register'&&!admin&&<>
              <fieldset className="auth-profile-fields">
                <legend>{isEn?'Your Profile':'ملفك الشخصي'}</legend>
                <div className="auth-field-row">
                  <label htmlFor="auth-first-name">{isEn?'First Name':'الاسم الأول'}</label>
                  <div className="auth-input"><UserRound size={18}/><input id="auth-first-name" value={firstName} onChange={e=>setFirstName(e.target.value)} autoComplete="given-name" placeholder={isEn?'e.g. Muhammad':'مثال: محمد'} required/></div>
                </div>
                <div className="auth-field-row">
                  <label htmlFor="auth-last-name">{isEn?'Last Name':'الاسم الأخير'}</label>
                  <div className="auth-input"><UserRound size={18}/><input id="auth-last-name" value={lastName} onChange={e=>setLastName(e.target.value)} autoComplete="family-name" placeholder={isEn?'e.g. Ahmad':'مثال: أحمد'} required/></div>
                </div>
                <div className="auth-field-row">
                  <label htmlFor="auth-country">{isEn?'Country':'البلد'}</label>
                  <CountrySelector id="auth-country" value={country} onChange={setCountry} required/>
                </div>
                <p className="auth-hint">{isEn?'Saved privately in your account only and never shared with anyone.':'تُحفظ هذه البيانات في حسابك وحده، ولا تظهر لغيرك. لا نشاركها مع أي جهة.'}</p>
              </fieldset>
            </>}
            {!reset&&<><label htmlFor="auth-email">{isEn?'Email Address':'البريد الإلكتروني'}</label><div className="auth-input"><Mail size={18}/><input id="auth-email" type="email" value={email} onChange={e=>setEmail(e.target.value)} autoComplete="email" placeholder="name@example.com" required dir="ltr"/></div></>}
            {!forgot&&<>
            <label htmlFor="auth-password">{isEn?'Password':'كلمة المرور'}</label><div className="auth-input"><LockKeyhole size={18}/><input id="auth-password" type={visible?'text':'password'} value={password} onChange={e=>setPassword(e.target.value)} autoComplete={mode==='register'||reset?'new-password':'current-password'} minLength={6} placeholder={isEn?'At least 6 characters':'ستة أحرف على الأقل'} required dir="ltr"/><button type="button" aria-label={visible?(isEn?'Hide password':'إخفاء كلمة المرور'):(isEn?'Show password':'إظهار كلمة المرور')} onClick={()=>setVisible(!visible)}>{visible?<EyeOff size={18}/>:<Eye size={18}/>}</button></div>
            {(mode==='register'||reset)&&<><label htmlFor="auth-confirm">{isEn?'Confirm Password':'تأكيد كلمة المرور'}</label><div className="auth-input"><LockKeyhole size={18}/><input id="auth-confirm" type={visible?'text':'password'} value={confirm} onChange={e=>setConfirm(e.target.value)} autoComplete="new-password" placeholder={isEn?'Re-enter your password':'أعد كتابة كلمة المرور'} required dir="ltr"/></div></>}
            </>}
            {error&&<p className="auth-error" role="alert">{error}</p>}{message&&<p className="auth-success" role="status">{message}</p>}
            {!(reset&&message)&&<button className="auth-submit" type="submit" disabled={busy||!authClient}>{busy?(isEn?'Please wait…':'جارٍ المتابعة...'):reset?(isEn?'Save Password':'حفظ كلمة المرور'):forgot?(isEn?'Send Reset Link':'إرسال رابط الاستعادة'):mode==='register'?(isEn?'Create Account':'إنشاء الحساب'):(isEn?'Sign In':'الدخول إلى حسابي')}{isEn?<ArrowRight size={18}/>:<ArrowLeft size={18}/>}</button>}
          </form>
          {!reset&&((forgot||mode==='login')&&<button type="button" className="auth-text-action" onClick={()=>{setForgot(!forgot);setError('');setMessage('')}}>{forgot?(isEn?'Back to Sign In':'العودة إلى تسجيل الدخول'):(isEn?'Forgot password?':'نسيت كلمة المرور؟')}</button>)}
          {reset&&<a className="auth-text-action" href={new URLSearchParams(window.location.search).get('returnTo')==='admin'?'/admin':'/'}>{isEn?'Back to Sign In':'العودة إلى تسجيل الدخول'}</a>}
          {!authClient&&<div className="auth-setup"><ShieldCheck size={19}/><p>{isEn?'Authentication service is currently unavailable; sign in and registration are paused.':'خدمة المصادقة غير متاحة حاليًا؛ تسجيل الدخول وإنشاء الحسابات متوقفان.'}</p></div>}
        </div>
        <section className="auth-seo" aria-labelledby="auth-seo-title"><h2 id="auth-seo-title">{isEn?'الربانيون — Learn & Live by the Quran and Sunnah':'الربانيون منصة للتعلم والعمل بالقرآن والسنة'}</h2><p>{isEn?'An Islamic companion for learning and practicing the Quran and Sunnah, strengthening faith, self-purification (Tazkiyah), and consistent daily worship.':'الربانيون منصة إسلامية للتعلم والعمل بالقرآن والسنة، وبناء الإيمان، وتعلم العقيدة، وتزكية النفس، والسير في منهج متدرج يجمع بين العلم والعمل.'}</p><nav aria-label={isEn?'Platform links':'روابط المنصة'}><a href="/about/">{isEn?'About':'من نحن'}</a><a href="/library/">{isEn?'Library':'مكتبة الربانيون'}</a><a href="/quran/">{isEn?'Noble Quran':'القرآن الكريم'}</a><a href="/sunnah/">{isEn?'Prophetic Sunnah':'السنة النبوية'}</a><a href="/tazkiyah/">{isEn?'Tazkiyah':'تزكية النفس'}</a><a href="/worship/">{isEn?'Worship':'العبادات'}</a><a href="/daily-program/">{isEn?'Daily Program':'برنامج يومي عملي للمسلم'}</a></nav></section>
        <p className="auth-foot"><span dir="rtl" lang="ar" data-no-translate="true">الرَّبَّانِيُّون</span>{isEn?' · Guided by the Quran & Sunnah':' · على هدي الكتاب والسنة'}</p>
      </section>
      <aside className="auth-story"><div className="auth-story-center"><div className="auth-brand-lockup"><img src="/brand/book-mark.svg" alt=""/><div className="auth-brand-copy"><strong dir="rtl" lang="ar" data-no-translate="true">الرَّبَّانِيُّون</strong><span>{isEn?'Beneficial knowledge, righteous action, and a humble heart.':'علمٌ نافع، وعملٌ صالح، وقلبٌ خاشع.'}</span><small>{isEn?'Guided by the Quran & Sunnah':'على هدي الكتاب والسنة'}</small></div></div><blockquote className="auth-rabbani-verse"><p dir="rtl" lang="ar" data-no-translate="true">﴿وَلَٰكِن كُونُوا رَبَّانِيِّينَ بِمَا كُنتُمْ تُعَلِّمُونَ الْكِتَابَ وَبِمَا كُنتُمْ تَدْرُسُونَ﴾</p>{isEn&&<p className="small" style={{marginTop:8,opacity:0.9}}>“Be pious scholars of the Lord because of what you have taught of the Scripture and because of what you have studied.”</p>}<cite>{isEn?"Surah Aal 'Imran, 3:79":'سورة آل عمران، الآية ٧٩'}</cite></blockquote></div><div className="auth-story-bottom"><span>{isEn?'My Day with Allah':'يومي مع الله'}</span><span>{isEn?'Journey to Allah':'السير إلى الله'}</span><span>{isEn?'The Strong Believer':'المؤمن القوي'}</span></div></aside>
    </div>
  </main>
}
