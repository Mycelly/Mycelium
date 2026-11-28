import { ScrollView } from 'react-native';

import { useTheme } from '../theme';
import { NotReady, NotReadyContent, notReadyContentStyle, Refresh } from '../ui/common';
import { ConsoleOverview } from '../ui/console/Overview';
import { useData } from '../ui/live';
import { NativeOverviewContent, nativeOverviewContentStyle } from '../ui/native/Overview';
import { ReportOverview } from '../ui/report/Overview';
import { SoftOverviewScreen } from '../ui/soft/Overview';

export default function Overview() {
  const t = useTheme();
  const { state } = useData();

  if (t.design === 'soft') return <SoftOverviewScreen />;

  // Native: one ScrollView for every state. Swapping ScrollViews (loading -> ready) loses the iOS large title.
  if (t.design !== 'report' && t.design !== 'console') {
    return (
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        style={{ backgroundColor: t.colors.bg }}
        contentContainerStyle={state.kind === 'ready' ? nativeOverviewContentStyle : notReadyContentStyle}
        refreshControl={<Refresh />}
      >
        {state.kind === 'ready' ? (
          <NativeOverviewContent summary={state.summary} demo={state.demo} error={state.error} />
        ) : (
          <NotReadyContent state={state} />
        )}
      </ScrollView>
    );
  }

  if (state.kind !== 'ready') return <NotReady state={state} />;
  const { summary, demo, error, contacts } = state;
  if (t.design === 'report') return <ReportOverview summary={summary} contacts={contacts} demo={demo} error={error} />;
  return <ConsoleOverview summary={summary} contacts={contacts} demo={demo} error={error} />;
}
