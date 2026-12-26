import { createContext, useContext, useLayoutEffect, useState } from 'react';

// Only an embedded form can hold up the weekly conversation. Standalone pages
// have no provider. Each editor owns its own registration, including on unmount.
export const DraftGuard = createContext<
  ((count: (value: number) => number) => void) | null
>(null);
export function useDraftGuard(active: boolean) {
  const register = useContext(DraftGuard);
  useLayoutEffect(() => {
    if (!register || !active) return;
    register((count) => count + 1);
    return () => register((count) => count - 1);
  }, [active, register]);
}
export function useFormGuard() {
  const embedded = !!useContext(DraftGuard);
  const [dirty, setDirty] = useState(false);
  useDraftGuard(dirty);
  return {
    canReset: embedded && dirty,
    onChange: (e: React.ChangeEvent<HTMLFormElement>) =>
      embedded &&
      setDirty(
        Array.from(new FormData(e.currentTarget).values()).some(Boolean),
      ),
    onReset: () => setDirty(false),
  };
}
