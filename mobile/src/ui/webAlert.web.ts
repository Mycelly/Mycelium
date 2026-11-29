// Web test mode only: react-native-web's Alert.alert does nothing, so confirms and menus would never answer.
// This maps them to the browser's alert / confirm dialogs.
import { Alert, type AlertButton } from 'react-native';

type Dialogs = { alert: (text: string) => void; confirm: (text: string) => boolean };

/** One button or none: a plain alert. Otherwise each non-cancel button is offered in turn; no to all = cancel. */
export function runWebAlert(title: string, message: string | null | undefined, buttons: AlertButton[] | undefined, d: Dialogs) {
  const text = message ? `${title}\n\n${message}` : title;
  const list = buttons ?? [];
  if (list.length <= 1) {
    d.alert(text);
    return list[0]?.onPress?.();
  }
  const choices = list.filter((b) => b.style !== 'cancel');
  for (const b of choices) {
    if (d.confirm(choices.length === 1 ? text : `${text}\n\n${b.text ?? 'OK'}?`)) return b.onPress?.();
  }
  return list.find((b) => b.style === 'cancel')?.onPress?.();
}

export function installWebAlert() {
  const w = globalThis as unknown as Partial<Dialogs>;
  if (!w.alert || !w.confirm) return;
  const d: Dialogs = { alert: (t) => w.alert!(t), confirm: (t) => w.confirm!(t) };
  Alert.alert = (title, message, buttons) => { void runWebAlert(title ?? '', message, buttons, d); };
}
