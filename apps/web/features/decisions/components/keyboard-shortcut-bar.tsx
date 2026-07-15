import styles from './decisions.module.css';

const shortcuts = [
  ['A', 'Accept'],
  ['E', 'Evidence'],
  ['C', 'Canvas'],
  ['J', 'Next'],
  ['K', 'Previous'],
] as const;

export function KeyboardShortcutBar() {
  return (
    <aside aria-label="Decision keyboard shortcuts" className={styles.shortcutBar}>
      {shortcuts.map(([key, label]) => (
        <span key={key}>
          <kbd>{key}</kbd> {label}
        </span>
      ))}
      <small>Shortcuts pause while typing.</small>
    </aside>
  );
}
