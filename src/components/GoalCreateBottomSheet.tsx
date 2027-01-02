import {useState, useEffect} from 'react';
import BottomSheet from './BottomSheet';
import {useLocale} from '../i18n/locale';
import {GoalStep} from '../goal-plan';

type CategoryChip = {
  key: string;
  label: string;
  icon: string;
};

type TemplateStep = {
  title: string;
  kind: 'recurring' | 'once' | 'measurable';
  freq?: string;
  interval?: number;
  byweekday?: number[];
  bymonthday?: number[];
  targetValue?: number;
  unit?: string;
};

type Template = {
  key: string;
  label: string;
  steps: TemplateStep[];
};

const CATEGORY_CHIPS: CategoryChip[] = [
  {key: 'ibada', label: 'عبادة', icon: 'Mosque'},
  {key: 'ilm', label: 'علم', icon: 'BookOpen'},
  {key: 'health', label: 'صحة وقوة', icon: 'Dumbbell'},
  {key: 'family', label: ' أسرة', icon: 'Users'},
  {key: 'rizq', label: 'رزق وعمل', icon: 'Coin'},
  {key: 'akhlak', label: 'أخلاق', icon: 'Heart'},
  {key: 'akhra', label: 'أخرى', icon: 'EllipsisHorizontal'},
];

const GOAL_TEMPLATES: Template[] = [
  {
    key: 'quran-khatm',
    label: 'خاتم القرآن',
    steps: [
      {title: 'قراءة part', kind: 'recurring', freq: 'daily'},
      {title: 'جزء من القرآن', kind: 'recurring', freq: 'weekly', byweekday: [4]},
    ],
  },
  {
    key: 'hifz-part',
    label: 'حفظ جزء',
    steps: [
      {title: 'حفظ جزءاً', kind: 'recurring', freq: 'daily'},
    ],
  },
  {
    key: 'qiyam-layl',
    label: 'قيام الليل',
    steps: [
      {title: 'ركعتان', kind: 'recurring', freq: 'daily'},
    ],
  },
  {
    key: 'wird-daily',
    label: 'الورد اليومي',
    steps: [
      {title: 'الأذكار', kind: 'recurring', freq: 'daily'},
    ],
  },
  {
    key: 'march',
    label: 'المشي',
    steps: [
      {title: 'مشي 30 دقيقة', kind: 'measurable', freq: 'daily', targetValue: 30, unit: 'دقيقة'},
    ],
  },
  {
    key: 'kitab',
    label: 'كتاب قراءة',
    steps: [
      {title: 'قراءة صفحات', kind: 'measurable', freq: 'daily', targetValue: 10, unit: 'صفحة'},
    ],
  },
];

export function GoalCreateBottomSheet({
  onGoalCreated,
  onClose,
}: {
  onGoalCreated: (goal: {
    id: string;
    title: string;
    niyahetu: string;
    category: string;
    targetDate: string;
    steps: GoalStep[];
  }) => void;
  onClose: () => void;
}) {
  const locale = useLocale();
  const isRtl = locale === 'ar';
  // Use any for internal state to avoid TypeScript strict mode issues
  const [state, setState] = useState<any>({
    title: '',
    niyahetu: '',
    targetDate: new Date().toISOString().split('T')[0],
    category: 'ibada',
    selectedTemplate: null,
    steps: [],
    stepForm: {
      title: '',
      kind: 'recurring',
      freq: 'daily',
    },
  });

  useEffect(() => {
    if (state.selectedTemplate) {
      const template = GOAL_TEMPLATES.find((t: any) => t.key === state.selectedTemplate);
      if (template) {
        const initialSteps = template.steps.map((s: any) => {
          const step: any = {
            id: `step-${Date.now()}`,
            title: s.title,
            period: 'custom',
            done: {},
          };
          if (s.kind === 'measurable') {
            step.target_value = s.targetValue ?? 0;
            step.unit = s.unit ?? '';
          }
          if (s.freq) {
            step.schedule = {
              freq: s.freq,
              interval: s.interval,
              byweekday: s.byweekday,
              bymonthday: s.bymonthday,
            };
          }
          return step;
        });
        setState((prev: any) => ({...prev, steps: initialSteps}));
      }
      setState((prev: any) => ({...prev, selectedTemplate: null}));
    }
  }, [state.selectedTemplate]);

  const handleCategoryChange = (key: string) => {
    setState((prev: any) => ({...prev, category: key}));
  };

  const handleTemplateChange = (key: string) => {
    setState((prev: any) => ({...prev, selectedTemplate: key}));
  };

  const handleStepFormChange = (field: string, value: any) => {
    setState((prev: any) => ({...prev, stepForm: {...prev.stepForm, [field]: value}}));
  };

  const addStep = () => {
    if (!state.stepForm.title.trim()) return;

    const step: any = {
      id: `step-${Date.now()}`,
      title: state.stepForm.title,
      period: 'custom',
      done: {},
    };

    if (state.stepForm.kind === 'measurable') {
      step.target_value = state.stepForm.targetValue ?? 0;
      step.unit = state.stepForm.unit ?? '';
    }

    if (state.stepForm.freq) {
      step.schedule = {
        freq: state.stepForm.freq,
        interval: state.stepForm.interval,
        byweekday: state.stepForm.byweekday,
        bymonthday: state.stepForm.bymonthday,
      };
    }

    setState((prev: any) => ({
      ...prev,
      steps: [...prev.steps, step],
      stepForm: {
        title: '',
        kind: 'recurring',
        freq: 'daily',
      },
    }));
  };

  const removeStep = (stepId: string) => {
    setState((prev: any) => ({
      ...prev,
      steps: prev.steps.filter((s: any) => s.id !== stepId),
    }));
  };

  const handleStepKindChange = (kind: string) => {
    setState((prev: any) => ({
      ...prev,
      stepForm: {...prev.stepForm, kind},
    }));
  };

  const handleScheduleChange = (freq: string, interval?: number, byweekday?: number[], bymonthday?: number[]) => {
    setState((prev: any) => ({
      ...prev,
      stepForm: {
        ...prev.stepForm,
        freq,
        interval,
        byweekday,
        bymonthday,
      },
    }));
  };

  const handleCreateGoal = () => {
    if (!state.title.trim() || state.steps.length === 0) return;

    const goal = {
      id: `goal-${Date.now()}`,
      title: state.title,
      niyahetu: state.niyahetu,
      category: state.category,
      targetDate: state.targetDate,
      steps: state.steps,
    };

    onGoalCreated(goal);
    onClose();
  };

  const handleTargetDateChange = (date: string) => {
    setState((prev: any) => ({...prev, targetDate: date}));
  };

  return (
    <BottomSheet open={true} title="هدفي" onClose={onClose}>
      <div className="goal-create-content" dir={isRtl ? 'rtl' : 'ltr'}>
        <div className="goal-step-1">
          <div className="form-group">
            <label className="form-label">عنوان الهدف</label>
            <input
              type="text"
              value={state.title}
              onChange={e => setState((prev: any) => ({...prev, title: e.target.value}))}
              maxLength={120}
              placeholder="например: حفظ جز من القرآن"
              required
            />
          </div>

          <div className="category-chips">
            {CATEGORY_CHIPS.map((chip: any) => (
              <div
                key={chip.key}
                className={`category-chip ${state.category === chip.key ? 'selected' : ''}`}
                onClick={() => handleCategoryChange(chip.key)}
                role="button"
                tabIndex={0}
              >
                <span>{chip.icon}</span>
                <span>{chip.label}</span>
              </div>
            ))}
          </div>

          <div className="niyahetu-group">
            <label className="form-label">نيّتي / لماذا</label>
            <textarea
              rows={3}
              value={state.niyahetu}
              onChange={e =>
                setState((prev: any) => ({...prev, niyahetu: e.target.value}))
              }
              maxLength={500}
              placeholder="ماذا تسعى لتحقيق؟"
            ></textarea>
          </div>

          <div className="target-date-group">
            <label className="form-label">التاريخ المستهدف</label>
            <input
              type="date"
              value={state.targetDate}
              onChange={e => handleTargetDateChange(e.target.value)}
            />
          </div>

          <div className="template-selector">
            <label className="form-label">اختر من قالب</label>
            <select
              value={state.selectedTemplate ?? ''}
              onChange={e => handleTemplateChange(e.target.value)}
            >
              <option value="">--لا_selected--</option>
              {GOAL_TEMPLATES.map((template: any) => (
                <option key={template.key} value={template.key}>
                  {template.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="goal-step-2">
          <div className="step-form">
            <div className="step-type-tabs">
              <button
                type="button"
                className={`step-type-tab ${state.stepForm.kind === 'recurring' ? 'active' : ''}`}
                onClick={() => handleStepKindChange('recurring')}
                role="button"
                tabIndex={0}
              >
recurring
              </button>
              <button
                type="button"
                className={`step-type-tab ${state.stepForm.kind === 'once' ? 'active' : ''}`}
                onClick={() => handleStepKindChange('once')}
                role="button"
                tabIndex={0}
              >
مرة واحدة
              </button>
              <button
                type="button"
                className={`step-type-tab ${state.stepForm.kind === 'measurable' ? 'active' : ''}`}
                onClick={() => handleStepKindChange('measurable')}
                role="button"
                tabIndex={0}
              >
 measurable
              </button>
            </div>

            {state.stepForm.kind === 'recurring' && (
              <div className="schedule-picker">
                <select
                  onChange={e => {
                    const freq = e.target.value;
                    handleScheduleChange(freq, undefined, undefined, undefined);
                  }}
                >
                  <option value="daily">يومي</option>
                  <option value="weekly">أسبوعي</option>
                  <option value="monthly">شهري</option>
                  <option value="yearly">سنوي</option>
                  <option value="custom">مخصص</option>
                </select>

                {state.stepForm.freq === 'weekly' && (
                  <div className="weekly-days">
                    <label className="form-label">أيام الأسبوع</label>
                    <div className="days-checkboxes">
                      {[0, 1, 2, 3, 4, 5, 6].map((dow: number) => {
                        const dayNames: string[] = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
                        return (
                          <label key={dow} className="day-label">
                            <input
                              type="checkbox"
                              value={dow}
                              checked={state.stepForm.byweekday?.includes(dow) || false}
                              onChange={() =>
                                handleScheduleChange(
                                  state.stepForm.freq ?? 'weekly',
                                  undefined,
                                  [...(state.stepForm.byweekday ?? []), dow],
                                  undefined
                                )
                              }
                            />
                            {dayNames[dow]}
                          </label>
                        );
                      })}
                    </div>
                  </div>
                )}

                {state.stepForm.freq === 'monthly' && (
                  <div className="monthly-days">
                    <label className="form-label">يوم الشهر</label>
                    <select
                      onChange={e =>
                        handleScheduleChange(
                          state.stepForm.freq ?? 'monthly',
                          undefined,
                          undefined,
                          e.target.value === '-1' ? [-1] : [Number(e.target.value)]
                        )
                      }
                    >
                      <option value="-1">آخر يوم في الشهر</option>
                      {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31].map((d: number) => (
                        <option key={d} value={d}>
                          {d}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {state.stepForm.freq === 'custom' && (
                  <div className="custom-interval">
                    <label className="form-label">كل كم يوم</label>
                    <input
                      type="number"
                      value={state.stepForm.interval ?? 1}
                      onChange={e =>
                        handleScheduleChange(
                          state.stepForm.freq ?? 'custom',
                          Number(e.target.value),
                          undefined,
                          undefined
                        )
                      }
                      min={1}
                    />
                  </div>
                )}
              </div>
            )}

            {state.stepForm.kind === 'measurable' && (
              <div className="measurable-fields">
                <div className="form-group">
                  <label className="form-label">الهدف الرقمي</label>
                  <input
                    type="number"
                    value={state.stepForm.targetValue ?? 0}
                    onChange={e =>
                      handleStepFormChange('targetValue', Number(e.target.value))}
                    min={0}
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">الوحدة</label>
                  <input
                    type="text"
                    value={state.stepForm.unit ?? ''}
                    onChange={e =>
                      handleStepFormChange('unit', e.target.value)}
                  />
                </div>
              </div>
            )}
          </div>

          <div className="step-actions">
            <button
              type="button"
              className="add-step-btn"
              onClick={addStep}
              disabled={!state.stepForm.title.trim()}
            >
اضافة خطوة
            </button>
          </div>

          {state.steps.length > 0 && (
            <div className="step-preview">
              <strong>ماذا سيبدو هذا الأسبوع؟</strong>
              <div className="preview-steps">
                {state.steps.map((step: any) => (
                  <div key={step.id} className="preview-step">
                    <span>{step.title}</span>
                    <span>
                      {step.period === 'custom' ? 'يومي' : step.period === 'daily' ? 'مرة واحدة' : `${step.target_value ?? 0}${step.unit ?? ''}`}
                    </span>
                    <button
                      type="button"
                      className="remove-step-btn"
                      onClick={() => removeStep(step.id)}
                      aria-label="حذف خطوة"
                    >
✕
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="goal-step-3">
          <div className="summary-card">
            <h3>ملخص الهدف</h3>
            <p>
              {state.title.length > 0 && <div>الهدف: {state.title}</div>}
              {state.niyahetu.length > 0 && (
                <div>{state.niyahetu}</div>
              )}
              {state.steps.length > 0 && (
                <div>
                  {state.steps.map((step: any) => (
                    <div key={step.id} className="summary-step">
                      {step.title}: {step.period === 'custom' ? 'يومي' : step.period === 'daily' ? 'مرة واحدة' : `${step.target_value ?? 0}${step.unit ?? ''}`}
                    </div>
                  ))}
                </div>
              )}
            </p>
          </div>

          <div className="action-buttons">
            <button
              type="button"
              className="cancel-btn"
              onClick={onClose}
            >
إلغاء
            </button>
            <button
              type="button"
              className="create-goal-btn"
              onClick={handleCreateGoal}
              disabled={state.steps.length === 0 || !state.title.trim()}
            >
إنشاءgoal
            </button>
          </div>
        </div>
      </div>
    </BottomSheet>
  );
}