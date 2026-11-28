import { useTheme } from '../../theme';
import { PixelHome } from '../../ui/pixel/Home';
import { SoftHome } from '../../ui/soft/Home';

export default function Home() {
  return useTheme().design === 'pixel' ? <PixelHome /> : <SoftHome />;
}
