import {useState} from 'react';

type GoalStep = {
  id: string;
  title: string;
  period: string;
  done: Record<string, boolean>;
};

type Goal = {
  id: string;
  title: string;
  steps: GoalStep[];
};

type GoalsListProps = {
  goals: Goal[];
};

export function GoalsList({goals}: GoalsListProps) {
  const [view, setView] = useState<'cards' | 'list'>('cards');

  return (
    <div>
      <button onClick={() => setView('cards')}>Cards view</button>
      <button onClick={() => setView('list')}>List view</button>

      {view === 'cards' && (
        <div>
          {goals.map((goal) => (
            <div key={goal.id} className="goal-card">
              <h3>{goal.title}</h3>
              <p>Steps: {goal.steps.length}</p>
            </div>
          ))}
        </div>
      )}

      {view === 'list' && (
        <div>
          {goals.map((goal) => (
            <div key={goal.id} className="goal-item">
              <strong>{goal.title}</strong>
              <ul>
                {goal.steps.map((step) => (
                  <li key={step.id}>
                    {step.title} ({step.period})
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}