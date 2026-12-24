import { useFocusEffect, usePathname, useRouter } from 'expo-router';
import { useCallback } from 'react';

import { loadTutorialSeen } from '@/lib/tutorial';
import { useAuthStore } from '@/stores/auth-store';
import { useNicknameGateStore } from '@/stores/nickname-gate-store';

let openedThisSession = false;

export function useTutorialGate() {
  const router = useRouter();
  const pathname = usePathname();
  const signedIn = useAuthStore((state) => state.status === 'signedIn');
  const userId = useAuthStore((state) => state.user?.id ?? null);
  const { userId: checkedId, result } = useNicknameGateStore();
  const ready = signedIn && checkedId === userId && (result === 'registered' || result === 'failed');

  useFocusEffect(
    useCallback(() => {
      if (!ready || openedThisSession || pathname === '/tutorial') return;
      let active = true;
      void loadTutorialSeen().then((seen) => {
        if (!active || seen || openedThisSession) return;
        openedThisSession = true;
        router.push('/tutorial');
      });
      return () => {
        active = false;
      };
    }, [pathname, ready, router])
  );
}
