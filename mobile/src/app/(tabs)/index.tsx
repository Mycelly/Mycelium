import { ScrollView } from 'react-native';

import { useTheme } from '../../theme';
import { NotReadyContent, notReadyContentStyle, Refresh } from '../../ui/common';
import { useData } from '../../ui/live';
import { NativeOverviewContent, nativeOverviewContentStyle } from '../../ui/native/Overview';
import { PixelHome } from '../../ui/pixel/Home';
import { SoftHome } from '../../ui/soft/Home';

export default function Home() {
  const t = useTheme();
  const { state } = useData();
  if (t.design === 'soft') return <SoftHome />;
  if (t.design === 'pixel') return <PixelHome />;

  // Native fallback: one ScrollView for every state.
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
