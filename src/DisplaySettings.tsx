import { useEffect, useRef, useState } from 'react';
import { SlidersHorizontal, X } from 'lucide-react';

// index.html applies the same saved values before first paint.
const THEMES = [['light', 'Light'], ['dark', 'Dark'], ['system', 'Same as phone/computer']] as const;
const SIZES = [['normal', 'Normal'], ['large', 'Large']] as const;
type Theme = typeof THEMES[number][0];
type TextSize = typeof SIZES[number][0];

// Storage can be blocked; the settings then last until the page is closed.
const read = (key: string) => { try { return localStorage.getItem(key); } catch { return null; } };
const save = (key: string, value: string) => { try { localStorage.setItem(key, value); } catch { /* keep the choice on screen */ } };

export default function DisplaySettings() {
  const [theme, setTheme] = useState<Theme>(() => THEMES.find(([v]) => v === read('cutsmart-theme'))?.[0] ?? 'light');
  const [size, setSize] = useState<TextSize>(() => read('cutsmart-text') === 'large' ? 'large' : 'normal');
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const close = () => { setOpen(false); button.current?.focus(); };

  useEffect(() => {
    save('cutsmart-theme', theme);
    const device = matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      const dark = theme === 'dark' || (theme === 'system' && device.matches);
      document.documentElement.dataset.theme = dark ? 'dark' : 'light';
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#10201f' : '#f5f1e8');
    };
    apply();
    if (theme !== 'system') return;
    device.addEventListener('change', apply);
    return () => device.removeEventListener('change', apply);
  }, [theme]);

  useEffect(() => {
    save('cutsmart-text', size);
    document.documentElement.dataset.text = size;
  }, [size]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);

  return <div className="settings">
    <button ref={button} type="button" className="settings-button" aria-label="Display settings" aria-expanded={open} title="Display settings" onClick={() => setOpen(!open)}><SlidersHorizontal size={18} /></button>
    {open && <>
      <div className="settings-backdrop" onClick={close} />
      <div className="settings-panel" role="dialog" aria-label="Display settings">
        <div className="settings-title"><strong>Display settings</strong><button type="button" aria-label="Close" onClick={close}><X size={16} /></button></div>
        <fieldset><legend>Theme</legend>{THEMES.map(([value, label]) => <label key={value}><input type="radio" name="theme" checked={theme === value} onChange={() => setTheme(value)} />{label}</label>)}</fieldset>
        <fieldset><legend>Text size</legend>{SIZES.map(([value, label]) => <label key={value}><input type="radio" name="text-size" checked={size === value} onChange={() => setSize(value)} />{label}</label>)}</fieldset>
      </div>
    </>}
  </div>;
}
