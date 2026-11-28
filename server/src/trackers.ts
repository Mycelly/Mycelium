// Tracker domains: public/trackers.json, tested equal to the app's mobile/src/capture/trackers.json.
import list from '../public/trackers.json' with { type: 'json' };
import { matches } from './blocks.ts';

const normalize = (d: string) => d.trim().replace(/\.+$/, '').toLowerCase();
const domains: ReadonlySet<string> = new Set(Object.keys(list).map(normalize));

/** Same rule as the app's matchTracker: the name or one of its parent domains is on the list. */
export const isTracker = (name: string): boolean => matches(domains, normalize(name));
