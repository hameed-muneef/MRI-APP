import {useState} from 'react';
import {useBackHandler} from '../../navigation/useBackHandler';
import type {Task, TaskSchedule} from '../../app-state';
import type {QuranAsset, QuranLearningState} from '../../quran/types';
import type {JourneySection} from '../../quran/journey';
import type {SessionPurpose} from '../../quran-mastery/types';
import {useLocale} from '../../i18n/locale';
import HifzMushafMode from './HifzMushafMode';
import MasteryWorkspace from './MasteryWorkspace';

type Props = {asset: QuranAsset; purpose: SessionPurpose; notify: (text: string) => void; onExit?: () => void; tasks?: Task[]; onTasks?: (t: Task[]) => void; taskSchedules?: Record<string, TaskSchedule>; onTaskSchedules?: (n: Record<string, TaskSchedule>) => void; state?: QuranLearningState; onState?: (next: QuranLearningState) => void; onOpenSection?: (section: JourneySection) => void};

// المسار الافتراضي: الصفحة الكاملة أولًا. الجلسة المفصّلة تبقى متاحة من شاشة البداية بلا فقد للبيانات.
export default function HifzHome({asset, purpose, notify, onExit, tasks, onTasks, taskSchedules, onTaskSchedules, state, onState, onOpenSection}: Props) {
  const isEn = useLocale() === 'en';
  const [detailed, setDetailed] = useState(false);
  // الرجوع من المصحف المفصّل يغلق طبقة المصحف ويعود إلى شاشة الدخول للحفظ التي جاء منها المستخدم،
  // ثم يعيده الرجوع التالي إلى التبويب الذي كان عليه (أو إلى صفحة القرآن إن دخل من خارجها).
  useBackHandler(() => setDetailed(false), detailed);
  return detailed
    ? <><button type="button" className="soft-btn" onClick={() => setDetailed(false)}>{isEn ? '← Full Page Mode' : '← الصفحة الكاملة'}</button><MasteryWorkspace asset={asset} purpose={purpose} notify={notify}/></>
    : <HifzMushafMode asset={asset} notify={notify} onDetailed={() => setDetailed(true)} onExit={onExit} tasks={tasks} onTasks={onTasks} taskSchedules={taskSchedules} onTaskSchedules={onTaskSchedules} state={state} onState={onState} onOpenSection={onOpenSection}/>;
}
