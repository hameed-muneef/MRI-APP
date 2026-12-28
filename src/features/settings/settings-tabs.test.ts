import {describe, expect, it} from 'vitest';
import {SETTINGS_TABS, nextSettingsTabIndex, settingsPanelId, settingsTabId} from './settings-tabs';

// The settings strip used to be five role="tab" buttons with no panel role and no
// keyboard handling. The DOM cannot be driven here (no jsdom), so the keyboard model
// and the id wiring are covered as pure logic.
describe('settings tab strip', () => {
  it('moves right and left with the arrow keys in LTR', () => {
    expect(nextSettingsTabIndex(0, 5, 'ArrowRight', false)).toBe(1);
    expect(nextSettingsTabIndex(4, 5, 'ArrowRight', false)).toBe(0);
    expect(nextSettingsTabIndex(0, 5, 'ArrowLeft', false)).toBe(4);
    expect(nextSettingsTabIndex(3, 5, 'ArrowLeft', false)).toBe(2);
  });

  it('flips the arrows in RTL so they follow the visual direction', () => {
    // Arabic UI: ArrowLeft is the next tab, ArrowRight is the previous one.
    expect(nextSettingsTabIndex(0, 5, 'ArrowLeft', true)).toBe(1);
    expect(nextSettingsTabIndex(4, 5, 'ArrowLeft', true)).toBe(0);
    expect(nextSettingsTabIndex(0, 5, 'ArrowRight', true)).toBe(4);
    expect(nextSettingsTabIndex(2, 5, 'ArrowRight', true)).toBe(1);
  });

  it('jumps to the edges with Home and End', () => {
    expect(nextSettingsTabIndex(3, 5, 'Home', false)).toBe(0);
    expect(nextSettingsTabIndex(3, 5, 'Home', true)).toBe(0);
    expect(nextSettingsTabIndex(1, 5, 'End', false)).toBe(4);
    expect(nextSettingsTabIndex(1, 5, 'End', true)).toBe(4);
  });

  it('leaves every other key to the browser', () => {
    for (const key of ['Tab', 'Enter', ' ', 'ArrowUp', 'ArrowDown', 'a']) {
      expect(nextSettingsTabIndex(2, 5, key, false)).toBeNull();
    }
  });

  it('has five tabs in the order they are rendered', () => {
    expect(SETTINGS_TABS).toEqual(['general', 'alarms', 'adhan', 'quiet', 'sound']);
  });

  it('gives every tab one distinct tab id and one distinct panel id', () => {
    const tabIds = SETTINGS_TABS.map(settingsTabId);
    const panelIds = SETTINGS_TABS.map(settingsPanelId);
    expect(new Set(tabIds).size).toBe(SETTINGS_TABS.length);
    expect(new Set(panelIds).size).toBe(SETTINGS_TABS.length);
    expect(tabIds.filter(id => panelIds.includes(id))).toEqual([]);
  });
});
