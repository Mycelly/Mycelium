import { NotReady } from '../ui/common';
import { useData } from '../ui/live';
import { NativeOverview } from '../ui/native/Overview';

export default function Overview() {
  const { state } = useData();
  if (state.kind !== 'ready') return <NotReady state={state} />;
  return <NativeOverview summary={state.summary} demo={state.demo} error={state.error} />;
}