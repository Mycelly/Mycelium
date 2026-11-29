import { usePrefs } from '../../ui/prefs';
import { ProLog } from '../../ui/pro/Log';
import { SimpleActivity } from '../../ui/simple/Activity';
import { SoftLive } from '../../ui/soft/Live';

export default function Live() {
  const { view } = usePrefs();
  return view === 'pro' ? <ProLog /> : view === 'detailed' ? <SoftLive /> : <SimpleActivity />;
}
