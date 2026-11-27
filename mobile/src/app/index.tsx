import { useTheme } from '../theme';
import { NotReady } from '../ui/common';
import { ConsoleOverview } from '../ui/console/Overview';
import { useData } from '../ui/live';
import { NativeOverview } from '../ui/native/Overview';
import { ReportOverview } from '../ui/report/Overview';

export default function Overview() {
  const { design } = useTheme();
  const { state } = useData();
  if (state.kind !== 'ready') return <NotReady state={state} />;
  const { summary, demo, error, contacts } = state;
  if (design === 'report') return <ReportOverview summary={summary} contacts={contacts} demo={demo} error={error} />;
  if (design === 'console') return <ConsoleOverview summary={summary} contacts={contacts} demo={demo} error={error} />;
  return <NativeOverview summary={summary} demo={demo} error={error} />;
}
