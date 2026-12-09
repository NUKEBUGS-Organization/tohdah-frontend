import { Stack, Text } from '@mantine/core';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { apiRequest } from '../api/client';

/** Shown until the API answers (and if it is unreachable). Matches the backend default base. */
const FALLBACK_COUNT = 10303;
const REFRESH_MS = 30_000;
const ANIMATE_MS = 1200;

function useCountUp(target: number): number {
  const [shown, setShown] = useState(target);
  const fromRef = useRef(target);

  useEffect(() => {
    const from = fromRef.current;
    if (from === target) return;
    const start = performance.now();
    let raf = 0;
    const tick = (t: number) => {
      const p = Math.min(1, (t - start) / ANIMATE_MS);
      const eased = 1 - Math.pow(1 - p, 3);
      const v = Math.round(from + (target - from) * eased);
      setShown(v);
      fromRef.current = v;
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target]);

  return shown;
}

/** Live "members signed up" counter for the landing page. */
export function SignupCounter() {
  const { data } = useQuery({
    queryKey: ['public', 'signup-count'],
    queryFn: () =>
      apiRequest<{ signupCount: number }>('GET', '/public/signup-count', undefined, {
        skipAuth: true,
      }),
    refetchInterval: REFRESH_MS,
    staleTime: REFRESH_MS,
    retry: 1,
  });
  const shown = useCountUp(data?.signupCount ?? FALLBACK_COUNT);

  return (
    <Stack align="center" gap={4}>
      <Text fw={700} size="xl" c="white" style={{ fontVariantNumeric: 'tabular-nums' }}>
        {shown.toLocaleString('en-US')}
      </Text>
      <Text size="sm" c="rgba(255,255,255,0.5)">
        Members signed up
      </Text>
    </Stack>
  );
}
