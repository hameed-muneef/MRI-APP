import {Component, type ErrorInfo, type ReactNode} from 'react';
import {frameOf, noteJsError} from './telemetry';

type Props={children: ReactNode;fallback?:ReactNode;storageKey?:string};

// مفاتيح حالة التطبيق: المفتاح المحلي، ومفاتيح الحسابات (rabbani-v1-user-<id>)، ونسخ .bak.
// إعادة الضبط يجب أن تصيب مفتاح المستخدم الحالي فعلًا، لا مفتاحًا ثابتًا لا وجود له.
const STATE_KEY_RE=/^rabbani-v1(?:-user-[^.]+)?(?:\.bak)?$/;

export function appStateKeysToReset(storageKey?:string): string[] {
  if (storageKey) return [storageKey, `${storageKey}.bak`];
  try {
    const keys: string[] = [];
    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i);
      if (key && STATE_KEY_RE.test(key)) keys.push(key);
    }
    return keys;
  } catch { return ['rabbani-v1']; }
}
type State={hasError:boolean;confirmReset:boolean};

// حاجز أخطاء عام: عند أي خلل غير متوقع لا تتحول الصفحة إلى فراغ،
// بل تتوفر شاشة استرجاع لإعادة التحميل أو إعادة الضبط.
export default class ErrorBoundary extends Component<Props,State> {
  override state: State = {hasError:false, confirmReset:false};

  static getDerivedStateFromError(): Partial<State> {
    return {hasError:true};
  }

  override componentDidCatch(error: unknown, info: ErrorInfo) {
    console.error('خطأ غير متوقع في المنصة:', error, info.componentStack);
    // نُسجّل الموضع فقط (ملف:سطر)، لا الرسالة ولا أي نص مستخدم.
    // componentStack الفارغ أو بلا إطار ملف لا يمنع التسجيل: نرجع لمكدس الخطأ.
    const fromComponentStack = frameOf(info.componentStack);
    const where = fromComponentStack !== 'unknown'
      ? fromComponentStack
      : frameOf((error as {stack?: string} | null)?.stack);
    noteJsError('boundary', where);
  }

  private reload=()=>window.location.reload();

  private confirmAndReset=()=>{
    for (const key of appStateKeysToReset(this.props.storageKey)) {
      try{localStorage.removeItem(key)}catch{/* تجاهل */}
    }
    window.location.reload();
  };

  override render() {
    if(!this.state.hasError) return this.props.children;
    if(this.props.fallback)return this.props.fallback;
    const isEn = typeof document !== 'undefined' && document.documentElement.lang === 'en';
    return <div dir={isEn ? 'ltr' : 'rtl'} style={{minHeight:'100vh',display:'flex',alignItems:'center',justifyContent:'center',background:'#163d34',color:'#f4f1ea',fontFamily: isEn ? 'system-ui, -apple-system, sans-serif' : 'Tajawal, sans-serif',padding:'24px'}}>
      <div style={{maxWidth:560,textAlign:'center',display:'grid',gap:16}}>
        <h1 style={{fontSize:24,margin:0}}>{isEn ? 'Something went wrong' : 'حدث خطأ غير متوقع'}</h1>
        <p style={{fontSize:15,lineHeight:1.8,margin:0}}>
          {isEn
            ? <>A technical error occurred, and your local data on this device is safe.<br/>Reload the page first, and only reset data if the issue persists.</>
            : <>حدث خلل تقني، وبياناتك على هذا الجهاز باقية.<br/>أعد التحميل أولًا، ولا تحذف البيانات إلا إذا تكرر الخطأ.</>}
        </p>
        {!this.state.confirmReset ? (
          <div style={{display:'flex',gap:10,justifyContent:'center',flexWrap:'wrap'}}>
            <button onClick={this.reload} style={btn('#f4f1ea','#163d34')}>{isEn ? 'Reload Page' : 'إعادة تحميل الصفحة'}</button>
            <button onClick={()=>this.setState({confirmReset:true})} style={btn('transparent')}>{isEn ? 'Clear Data & Reset' : 'حذف البيانات وإعادة الضبط'}</button>
          </div>
        ) : (
          <div style={{display:'grid',gap:10,padding:14,borderRadius:12,background:'rgba(0,0,0,0.22)'}}>
            <p style={{margin:0,fontSize:14}}>{isEn ? 'Deleting local data on this device is permanent and cannot be undone.' : 'حذف بيانات هذا الحساب من هذا الجهاز نهائي ولا يمكن التراجع.'}</p>
            <div style={{display:'flex',gap:10,justifyContent:'center',flexWrap:'wrap'}}>
              <button onClick={this.confirmAndReset} style={btn('#fff','#a64137')}>{isEn ? 'Confirm Delete & Reset' : 'تأكيد الحذف وإعادة الضبط'}</button>
              <button onClick={()=>this.setState({confirmReset:false})} style={btn('transparent')}>{isEn ? 'Cancel' : 'إلغاء'}</button>
            </div>
          </div>
        )}
      </div>
    </div>;
  }
}

function btn(foreground:string, background:string='rgba(244,241,234,0.12)'): React.CSSProperties {
  return {border:`1px solid ${foreground==='#163d34'?'transparent':'rgba(244,241,234,0.4)'}`,borderRadius:10,padding:'10px 18px',fontSize:14,cursor:'pointer',color:foreground,background};
}
