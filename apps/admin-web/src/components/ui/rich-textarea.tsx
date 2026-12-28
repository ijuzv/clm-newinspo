import { TextArea, type TextAreaProps } from './textarea.js';

export type RichTextAreaProps = TextAreaProps & {
  /**
   * `plain` = textarea (current).
   * `rich` reserved for a future editor (TipTap/etc.) — same value/onChange contract.
   */
  mode?: 'plain' | 'rich';
};

/**
 * Future-safe rich text field. Ships as plain textarea until a rich editor is added.
 */
export function RichTextArea({ mode = 'plain', ...props }: RichTextAreaProps) {
  // ponytail: rich mode not wired yet — keep API stable so callers don't churn
  void mode;
  return <TextArea {...props} className={['ui-rich-textarea', props.className].filter(Boolean).join(' ')} />;
}
