/**
 * Reports the same failure at most once per session: the storage-full toast used to
 * re-fire on every state change while the write kept failing.
 */
export function createOnceReporter(report: (message: string) => void): (message: string) => void {
  let reported = false;
  return message => {
    if (reported) return;
    reported = true;
    report(message);
  };
}
