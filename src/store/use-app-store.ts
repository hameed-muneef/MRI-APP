// مخزن الحالة (PR-21): الحالة المحلية + الحفظ على الجهاز + المزامنة السحابية في مكان
// واحد. App.tsx يستدعيه بدل أن يحمل عشرات الأسطر من useState/useEffect.
// لا يغيّر أي سلوك: نفس مفاتيح التخزين، ونفس توقيت الحفظ، ونفس ترتيب الطابور.
import {useEffect, useRef, useState} from 'react';
import type {Dispatch, SetStateAction} from 'react';
import type {User} from '@supabase/supabase-js';
import {applyRemoteState} from '../achievement/log';
import {load, serializeState, type State} from '../app-state';
import {fetchCloudState, saveCloudState} from '../cloud-state';

export type SyncStatus = 'saved' | 'saving' | 'offline';

export type AppStore = {
  storageKey: string;
  state: State;
  setState: Dispatch<SetStateAction<State>>;
  update: (fn: (s: State) => State) => void;
  cloudReady: boolean;
  syncStatus: SyncStatus;
  retrySync: () => void;
};

/**
 * @param user المستخدم الحالي، أو null في الوضع المحلي.
 * @param onStorageError يُنادى إذا فشل الحفظ على الجهاز (رسالة للمستخدم).
 */
export function useAppStore({user, onStorageError}: {user: User | null; onStorageError: (message: string) => void}): AppStore {
  const storageKey = user ? `rabbani-v1-user-${user.id}` : 'rabbani-v1';
  const [state, setState] = useState<State>(() => load(storageKey));
  const [cloudReady, setCloudReady] = useState(!user);
  const [cloudWritable, setCloudWritable] = useState(false);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('saved');
  const [retrySync, setRetrySync] = useState(0);
  const pendingKey = `${storageKey}-pending`;
  const saveQueue = useRef<Promise<void>>(Promise.resolve());
  const saveRevision = useRef(0);

  // مرجع ثابت للدالة: تغييره لا يجب أن يعيد كتابة التخزين في كل render.
  const onStorageErrorRef = useRef(onStorageError);
  onStorageErrorRef.current = onStorageError;

  useEffect(() => {
    try {
      localStorage.setItem(storageKey, serializeState(state));
    } catch {
      onStorageErrorRef.current('تعذر حفظ البيانات على هذا الجهاز. صدّر بياناتك قبل إغلاق الصفحة.');
    }
  }, [state, storageKey]);

  useEffect(() => {
    if (!user) return;
    let active = true;
    fetchCloudState(user.id)
      .then(remote => {
        if (active) {
          if (remote && !localStorage.getItem(pendingKey)) setState(cur => applyRemoteState(cur, remote));
          setCloudWritable(true);
        }
      })
      .catch(() => {
        if (active) {
          setCloudWritable(false);
          setSyncStatus('offline');
        }
      })
      .finally(() => {
        if (active) setCloudReady(true);
      });
    return () => {
      active = false;
    };
  }, [user, storageKey, pendingKey, retrySync]);

  useEffect(() => {
    if (!user || !cloudReady) return;
    localStorage.setItem(pendingKey, '1');
    const revision = ++saveRevision.current;
    if (!cloudWritable) return;
    const timer = window.setTimeout(() => {
      setSyncStatus('saving');
      saveQueue.current = saveQueue.current.catch(() => {}).then(() => saveCloudState(user.id, state));
      saveQueue.current
        .then(() => {
          if (saveRevision.current === revision) {
            localStorage.removeItem(pendingKey);
            setSyncStatus('saved');
          }
        })
        .catch(() => setSyncStatus('offline'));
    }, 650);
    return () => window.clearTimeout(timer);
  }, [state, user, cloudReady, cloudWritable, pendingKey]);

  const update = (fn: (s: State) => State) => setState(fn);

  return {
    storageKey,
    state,
    setState,
    update,
    cloudReady,
    syncStatus,
    retrySync: () => setRetrySync(x => x + 1),
  };
}
