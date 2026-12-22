// مخزن الحالة (PR-21): الحالة المحلية وحفظها على الجهاز في مكان واحد.
// كل البيانات محلية على الجهاز؛ لا يوجد مسار سحابي.
import {useEffect, useRef, useState} from 'react';
import type {Dispatch, SetStateAction} from 'react';
import type {User} from '@supabase/supabase-js';
import {load, serializeState, type State} from '../app-state';
import {createOnceReporter} from './storage-error-report';

export type AppStore = {
  storageKey: string;
  state: State;
  setState: Dispatch<SetStateAction<State>>;
  update: (fn: (s: State) => State) => void;
};

/**
 * @param user المستخدم الحالي، أو null في الوضع المحلي.
 * @param onStorageError يُنادى إذا فشل الحفظ على الجهاز (رسالة للمستخدم).
 */
export function useAppStore({user, onStorageError}: {user: User | null; onStorageError: (message: string) => void}): AppStore {
  const storageKey = user ? `rabbani-v1-user-${user.id}` : 'rabbani-v1';
  const [state, setState] = useState<State>(() => load(storageKey));

  // مرجع ثابت للدالة: تغييره لا يجب أن يعيد كتابة التخزين في كل render.
  const onStorageErrorRef = useRef(onStorageError);
  onStorageErrorRef.current = onStorageError;
  const reportStorageErrorRef = useRef<((message: string) => void) | null>(null);
  if (!reportStorageErrorRef.current) {
    reportStorageErrorRef.current = createOnceReporter(message => onStorageErrorRef.current(message));
  }

  useEffect(() => {
    try {
      localStorage.setItem(storageKey, serializeState(state));
    } catch {
      reportStorageErrorRef.current?.('تعذر حفظ البيانات على هذا الجهاز. صدّر بياناتك قبل إغلاق الصفحة.');
    }
  }, [state, storageKey]);

  const update = (fn: (s: State) => State) => setState(fn);

  return {storageKey, state, setState, update};
}
