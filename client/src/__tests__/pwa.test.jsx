import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { useInstallPrompt } from '../utils/pwa.js';

describe('useInstallPrompt', () => {
  it('captures beforeinstallprompt and clears state when accepted', async () => {
    const { result } = renderHook(() => useInstallPrompt());
    expect(result.current.canInstall).toBe(false);

    const promptMock = vi.fn().mockResolvedValue(undefined);
    const installEvent = new Event('beforeinstallprompt');
    installEvent.preventDefault = vi.fn();
    installEvent.prompt = promptMock;
    installEvent.userChoice = Promise.resolve({ outcome: 'accepted' });

    act(() => {
      window.dispatchEvent(installEvent);
    });

    expect(installEvent.preventDefault).toHaveBeenCalled();
    expect(result.current.canInstall).toBe(true);

    let accepted = false;
    await act(async () => {
      accepted = await result.current.promptInstall();
    });

    expect(promptMock).toHaveBeenCalledTimes(1);
    expect(accepted).toBe(true);
    expect(result.current.canInstall).toBe(false);
  });

  it('hides install action when appinstalled event fires', () => {
    const { result } = renderHook(() => useInstallPrompt());

    const installEvent = new Event('beforeinstallprompt');
    installEvent.preventDefault = vi.fn();

    act(() => {
      window.dispatchEvent(installEvent);
    });
    expect(result.current.canInstall).toBe(true);

    act(() => {
      window.dispatchEvent(new Event('appinstalled'));
    });
    expect(result.current.canInstall).toBe(false);
  });
});
