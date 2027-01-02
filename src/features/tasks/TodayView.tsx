import {useState, useEffect} from 'react';
import {useLocale} from '../../i18n/locale';
import {GoalStep} from '../../goal-plan';

type SectionName = 'overdue' | 'today' | 'this-week';

type StepInfo = {
  step: GoalStep;
  goalTitle: string;
  periodDesc: string;
  isOverdue: boolean;
  isToday: boolean;
  isThisWeek: boolean;
};

const SectionLabels: Record<SectionName, string> = {
  overdue: 'متأخرة',
  today: 'اليوم',
  'this-week': 'قادمة هذا الأسبوع',
};

const TodayView: React.FC<{goals: GoalStep[]}> = ({goals}) => {
  const locale = useLocale();
  const isRtl = locale === 'ar';

  const [sections, setSections] = useState<{
    overdue: StepInfo[];
    today: StepInfo[];
    'this-week': StepInfo[];
  }>({
    overdue: [],
    today: [],
    'this-week': [],
  });

  useEffect(() => {
    const computeSections = () => {
      const overdue: StepInfo[] = [];
      const today: StepInfo[] = [];
      const thisWeek: StepInfo[] = [];
      const now = new Date();

      goals.forEach((step: GoalStep) => {
        const period = step.period || 'daily';
        const customDate = step.customDate;

        // Simple next occurrence logic based on period
        let nextDate: Date | null = null;

        if (period === 'daily') {
          // Daily: due every day, check if not already completed
          nextDate = new Date();
        } else if (period === 'weekly') {
          // Weekly: due on specific day, simplified
          nextDate = new Date();
          nextDate.setDate(nextDate.getDate() + 7); // next week
        } else if (period === 'monthly') {
          // Monthly: due on specific day
          nextDate = new Date();
          nextDate.setMonth(nextDate.getMonth() + 1);
          nextDate.setDate(1);
        } else if (period === 'custom' && customDate) {
          // Custom one-time
          nextDate = new Date(customDate);
        }

        if (nextDate) {
          const isToday = 
            nextDate.getFullYear() === now.getFullYear() &&
            nextDate.getMonth() === now.getMonth() &&
            nextDate.getDate() === now.getDate();

          const isOverdue = nextDate < now;
          const isThisWeek = nextDate.getTime() - now.getTime() <= 7 * 24 * 60 * 60 * 1000 && nextDate > now;

          const periodDesc = period === 'daily' ? 'يومي' : period === 'weekly' ? 'أسبوعي' : period === 'monthly' ? 'شهري' : 'مخصص';

          const stepInfo: StepInfo = {
            step,
            goalTitle: 'Goal',
            periodDesc,
            isOverdue: isOverdue,
            isToday: isToday,
            isThisWeek: isThisWeek,
          };

          if (isOverdue) {
            overdue.push(stepInfo);
          } else if (isToday) {
            today.push(stepInfo);
          } else if (isThisWeek) {
            thisWeek.push(stepInfo);
          }
        }
      });

      setSections({
        overdue,
        today,
        'this-week': thisWeek,
      });
    };

    computeSections();
  }, [goals]);

  const renderStep = (stepInfo: StepInfo) => (
    <div className="step-item" key={stepInfo.step.id}>
      <span className="step-title">{stepInfo.step.title}</span>
      <span className="period-desc">{stepInfo.periodDesc}</span>
      <span className="status-badge">
        {stepInfo.isOverdue ? 'متأخرة' : stepInfo.isToday ? 'اليوم' : 'هذا الأسبوع'}
      </span>
    </div>
  );

  const renderSection = (name: string, steps: StepInfo[], label: string) => {
    if (steps.length === 0) return null;
    return (
      <div key={name} className="today-section">
        <h2 className="section-title" dir={isRtl ? 'rtl' : 'ltr'}>
          {label}
        </h2>
        <div className="steps-list" dir={isRtl ? 'rtl' : 'ltr'}>
          {steps.map(stepInfo => renderStep(stepInfo))}
        </div>
      </div>
    );
  };

  return (
    <div className="today-view" dir={isRtl ? 'rtl' : 'ltr'}>
      <h1 className="today-header" dir={isRtl ? 'rtl' : 'ltr'}>
        {isRtl ? 'ال agora' : 'Today'}
      </h1>
      <div className="sections-container">
        {renderSection('overdue', sections.overdue, SectionLabels.overdue)}
        {renderSection('today', sections.today, SectionLabels.today)}
        {renderSection('this-week', sections['this-week'], SectionLabels['this-week'])}
      </div>
    </div>
  );
};

export default TodayView;