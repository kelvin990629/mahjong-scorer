export async function acquireScreenWakeLock(): Promise<() => void> {
  if (
    typeof navigator === 'undefined' ||
    !('wakeLock' in navigator) ||
    typeof navigator.wakeLock?.request !== 'function'
  ) {
    return () => {};
  }

  let sentinel: WakeLockSentinel | null = null;
  let released = false;

  const requestLock = async () => {
    if (released || document.visibilityState !== 'visible') return;
    try {
      sentinel = await navigator.wakeLock.request('screen');
    } catch {
      // Ignore unsupported/battery-saver rejections silently
    }
  };

  const onVisibilityChange = () => {
    if (document.visibilityState === 'visible' && !released) {
      void requestLock();
    }
  };

  await requestLock();
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', onVisibilityChange);
  }

  return () => {
    released = true;
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', onVisibilityChange);
    }
    if (sentinel) {
      void sentinel.release().catch(() => {});
      sentinel = null;
    }
  };
}
