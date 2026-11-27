import { NotReady } from '../ui/common';
import { useData } from '../ui/data';
import { NativeOverview } from '../ui/native/Overview';

export default function Overview() {
  const data = useData();
  if (data.kind !== 'ready') return <NotReady state={data} />;
  return <NativeOverview summary={data.summary} demo={data.demo} />;
}
