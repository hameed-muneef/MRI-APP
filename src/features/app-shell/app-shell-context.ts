// نوع سياق القوقعة (PR-21): ما تحتاجه الشاشة الخارجية فقط، بلا أي منطق.
import type {User} from '@supabase/supabase-js';
import type {State, View} from '../../app-state';
import type {Profile} from '../../user-profile';
import type {AudioCategory} from '../../audio/types';

export type AppShellContext = {
  view: View;
  navigate: (v: View) => void;
  navigateBack: () => void;
  user: User | null;
  admin: boolean;
  profile: Profile | null;
  state: State;
  notify: (message: string) => void;
  syncStatus: 'saved' | 'saving' | 'offline';
  retrySync: () => void;
  isOnline: boolean;
  toast: string;
  openAudioCategory: (category: AudioCategory) => void;
  crumbs: Record<View, string>;
  onLeave: () => void;
};
