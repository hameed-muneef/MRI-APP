/** Reminder utilities */
type Reminder = {
  id: string;
  stepId: string;
  title: string;
  enabled: boolean;
  time: string; // HH:MM format
  type: 'time' | 'prayer';
  prayer?: 'fajr' | 'maghrib' | 'isha';
  offset?: number; // minutes before/after prayer
};

// Separate reminders store - not stored on GoalStep directly
const remindersMap: Map<string, Reminder> = new Map();

/** Add reminder to the store */
export function addReminder(reminder: Reminder): string {
  remindersMap.set(reminder.id, reminder);
  return reminder.id;
}

/** Get reminder from the store */
export function getReminder(id: string): Reminder | undefined {
  return remindersMap.get(id);
}

/** Get all reminders */
export function getAllReminders(): Reminder[] {
  return Array.from(remindersMap.values());
}

/** Check if a step has a reminder */
export function stepHasReminder(stepId: string): boolean {
  return remindersMap.has(stepId);
}

/** Remove a reminder */
export function removeReminder(id: string): boolean {
  return remindersMap.delete(id);
}