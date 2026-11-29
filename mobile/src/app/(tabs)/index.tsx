import { DetailedHome } from '../../ui/detailed/Home';
import { usePrefs } from '../../ui/prefs';
import { ProOverview } from '../../ui/pro/Overview';
import { SimpleHome } from '../../ui/simple/Home';

export default function Home() {
  const { view } = usePrefs();
  return view === 'pro' ? <ProOverview /> : view === 'detailed' ? <DetailedHome /> : <SimpleHome />;
}
