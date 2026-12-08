/** Localized presentation primitives. Business data and editable values are never mutated.
 * Use localize={false} for names, addresses and user/AI-authored content.
 */
import { forwardRef, type ReactNode, type ComponentRef } from 'react';
import {
  Text as NativeText,
  TextInput as NativeTextInput,
  View as NativeView,
  Pressable as NativePressable,
  Alert as NativeAlert,
  Platform,
  StyleSheet,
  type TextProps,
  type TextInputProps,
  type ViewProps,
  type PressableProps,
} from 'react-native';
import { useLanguage } from './LanguageContext';
import { localize } from './localize';

function translateChildren(children: ReactNode, language: 'ar' | 'en'): ReactNode {
  if (typeof children === 'string') return localize(children, language);
  if (Array.isArray(children)) return children.map(child => translateChildren(child, language));
  return children;
}
export function Text({ children, style, localize: enabled = true, ...props }: TextProps & { localize?: boolean }) {
  const { language, isRTL } = useLanguage();
  const flat = StyleSheet.flatten(style);
  return <NativeText {...props} accessibilityLabel={props.accessibilityLabel && localize(props.accessibilityLabel, language)}
    style={[{ writingDirection: !enabled ? 'auto' : isRTL ? 'rtl' : 'ltr', textAlign: isRTL ? 'right' : 'left' }, style,
      isRTL && flat?.textAlign === 'left' ? { textAlign: 'right' } : undefined,
      isRTL ? { fontFamily: Platform.OS === 'ios' ? 'System' : 'sans-serif', letterSpacing: 0 } : undefined]}>
    {enabled ? translateChildren(children, language) : children}
  </NativeText>;
}
export const TextInput = forwardRef<ComponentRef<typeof NativeTextInput>, TextInputProps>(function TextInput(props, ref) {
  const { language, isRTL } = useLanguage();
  const ltr = props.keyboardType === 'email-address' || props.keyboardType === 'phone-pad'
    || props.keyboardType === 'number-pad' || props.keyboardType === 'decimal-pad'
    || props.autoComplete?.includes('password') || props.secureTextEntry;
  return <NativeTextInput {...props} ref={ref}
    placeholder={props.placeholder && localize(props.placeholder, language)}
    accessibilityLabel={props.accessibilityLabel && localize(props.accessibilityLabel, language)}
    style={[props.style, { writingDirection: ltr ? 'ltr' : isRTL ? 'rtl' : 'ltr', textAlign: ltr ? 'left' : isRTL ? 'right' : 'left' }]} />;
});
export function View({ style, ...props }: ViewProps) {
  const { isRTL, language } = useLanguage();
  const flat = StyleSheet.flatten(style);
  const direction = flat?.direction ?? (isRTL ? 'rtl' : 'ltr');
  if (Platform.OS === 'web') {
    const { direction: ignoredDirection, ...webStyle } = flat ?? {};
    void ignoredDirection;
    return <NativeView {...props} {...{ dir: direction, lang: language }} style={webStyle} />;
  }
  return <NativeView {...props} style={[{ direction }, style]} />;
}
export function Pressable(props: PressableProps) {
  const { language } = useLanguage();
  return <NativePressable {...props} accessibilityLabel={props.accessibilityLabel && localize(props.accessibilityLabel, language)}
    accessibilityHint={props.accessibilityHint && localize(props.accessibilityHint, language)} />;
}
export const Alert = {
  alert: ((title, message, buttons, options) => {
    const localizedButtons = buttons?.map(button => ({ ...button, text: button.text && localize(button.text) }));
    if (Platform.OS !== 'web') return NativeAlert.alert(localize(title ?? ''), message && localize(message), localizedButtons, options);
    const content = [localize(title ?? ''), message && localize(message)].filter(Boolean).join('\n\n');
    // RN web does not implement Alert. Browser dialogs keep validation and confirmations usable.
    if (!localizedButtons || localizedButtons.length <= 1) {
      window.alert(content); localizedButtons?.[0]?.onPress?.(); return;
    }
    const accepted = window.confirm(content);
    const button = accepted ? localizedButtons.find(button => button.style !== 'cancel') : localizedButtons.find(button => button.style === 'cancel');
    button?.onPress?.();
  }) as typeof NativeAlert.alert,
};
