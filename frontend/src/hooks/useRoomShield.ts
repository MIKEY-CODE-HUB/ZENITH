'use client';

import { useEffect, useState } from 'react';
import { api } from '@/lib/api';

const shieldErrors: Record<string, string> = {
  room_changed: 'Chrome could not match this tab to the focus room. Reconnect from the extension popup.',
  session_inactive: 'A Quiet Place to Study did not confirm an active protected session. Retry Shield or start a new focus session.',
  session_expired: 'This focus session expired. Start a new session to enable Shield.',
  status_unreachable: 'The extension could not reach A Quiet Place to Study to verify this session. Check your connection, then retry.',
  rules_rejected: 'Chrome rejected the blocking rules. Check the extension’s Errors panel in chrome://extensions.',
  extension_error: 'Chrome could not verify the focus tab. Reload this A Quiet Place to Study tab or reconnect through the extension popup.',
  extension_reloaded: 'The extension was reloaded. Open its popup and select Reconnect current focus room.',
};

const extensionId = 'iacdabhpidaenkpfpjgifigeknnjjlmi';

type ShieldReply = { active?: boolean; reason?: string };

function requestChromeShield(message: object): Promise<ShieldReply | undefined> {
  const runtime = (window as Window & { chrome?: {
    runtime?: {
      lastError?: unknown;
      sendMessage?: (id: string, payload: object, reply: (result?: ShieldReply) => void) => void;
    };
  } }).chrome?.runtime;
  return new Promise(resolve => {
    if (!runtime?.sendMessage) return resolve(undefined);
    try {
      runtime.sendMessage(extensionId, message, reply => {
        resolve(runtime.lastError ? undefined : reply);
      });
    } catch {
      resolve(undefined);
    }
  });
}

export function endChromeShield(sessionId: string) {
  const message = { type: 'ZENITH_ROOM_ENDED', focusSessionId: sessionId };
  // Keep the content script path for older installs.
  window.postMessage(message, window.location.origin);
  void requestChromeShield(message);
}

export function useRoomShield(sessionId: string | null, enabled: boolean, deadline: number | null) {
  const [android, setAndroid] = useState(false);
  const [androidHref, setAndroidHref] = useState<string | null>(null);
  const [desktopPlatform, setDesktopPlatform] = useState<'mac' | 'win'>('mac');
  const [attempt, setAttempt] = useState(0);
  const [desktopStatus, setDesktopStatus] = useState<'idle' | 'active' | 'setup_needed' | 'permission_required' | 'disconnected'>('idle');
  const [state, setState] = useState<{ status: 'checking' | 'active' | 'unavailable' | 'stopped'; message?: string }>({ status: 'checking' });

  useEffect(() => {
    if (!sessionId || !enabled || deadline === null) return;
    if (deadline <= Date.now()) {
      setState({ status: 'stopped' });
      return;
    }
    const origin = window.location.origin;
    const onAndroid = /Android/i.test(window.navigator.userAgent);
    setAndroid(onAndroid);
    setAndroidHref(null);
    const requestId = crypto.randomUUID();
    let cancelled = false;
    let replied = false;
    let expired = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    setState({ status: 'checking' });
    setDesktopStatus('idle');

    function onStatus(event: MessageEvent) {
      if (expired || event.source !== window || event.origin !== origin) return;
      if (event.data?.type === 'ZENITH_DESKTOP_STATUS' && event.data.focusSessionId === sessionId) {
        const status = event.data.state;
        if (event.data.platform === 'win' || event.data.platform === 'mac') setDesktopPlatform(event.data.platform);
        if (status === 'active' || status === 'setup_needed' || status === 'disconnected' || status === 'permission_required') setDesktopStatus(status);
        return;
      }
      if (event.data?.type === 'ZENITH_RETRY_SHIELD') {
        setAttempt(value => value + 1);
        return;
      }
      if (event.data?.type !== 'ZENITH_SHIELD_STATUS') return;
      const status = event.data;
      if (status.focusSessionId && status.focusSessionId !== sessionId) return;
      if (status.requestId && status.requestId !== requestId) return;
      if (!status.requestId && !status.focusSessionId && replied) return;
      replied = true;
      clearTimeout(timer);
      if (status.active === true) setState({ status: 'active' });
      else if (status.stopped === true) setState({ status: 'stopped' });
      else setState({ status: 'unavailable', message: (typeof status.reason === 'string' && Object.hasOwn(shieldErrors, status.reason) && shieldErrors[status.reason]) || 'Chrome could not activate Shield. Open the extension popup and reconnect this room.' });
    }

    const stopAtDeadline = window.setTimeout(() => {
      expired = true;
      clearTimeout(timer);
      setState({ status: 'stopped' });
      setAndroidHref(null);
      endChromeShield(sessionId);
    }, deadline - Date.now());

    window.addEventListener('message', onStatus);
    void (async () => {
      try {
        const blocker = await api.activateBlocker(sessionId, 'BLOCK', AbortSignal.timeout(10_000));
        if (cancelled || expired) return;
        if (!blocker.success || !blocker.blockerToken) throw new Error('A Quiet Place to Study could not authorize the Shield.');
        if (onAndroid) {
          const url = new URL(origin);
          const params = new URLSearchParams({
            host: url.hostname, id: sessionId, token: blocker.blockerToken, expiresAt: String(deadline),
          });
          setAndroidHref(`intent://session?${params.toString()}#Intent;scheme=zenithshield;package=app.zenith.shield;S.browser_fallback_url=${encodeURIComponent(origin + '/blocker#android-shield')};end`);
          return;
        }
        timer = setTimeout(() => {
          setState({ status: 'unavailable', message: 'Chrome did not respond. Open the extension popup and select Reconnect current focus room.' });
        }, 6500);
        const message = {
          type: 'ZENITH_BLOCKER_ACTIVATE', requestId, roomUrl: window.location.href,
          focusSessionId: sessionId, blockerToken: blocker.blockerToken, expiresAt: deadline,
        };
        const response = await requestChromeShield(message);
        if (cancelled || expired) return;
        if (response) {
          window.postMessage({ type: 'ZENITH_SHIELD_STATUS', requestId, focusSessionId: sessionId, ...response }, origin);
        } else {
          window.postMessage(message, origin);
        }
      } catch (error) {
        if (!cancelled && !expired) setState({ status: 'unavailable', message: error instanceof Error ? error.message : 'A Quiet Place to Study could not authorize the Shield.' });
      }
    })();

    return () => {
      cancelled = true;
      clearTimeout(stopAtDeadline);
      clearTimeout(timer);
      window.removeEventListener('message', onStatus);
    };
  }, [deadline, enabled, sessionId, attempt]);

  return {
    ...state, desktopStatus, desktopPlatform, android, androidHref,
    status: enabled ? state.status : 'off' as const,
    retry: () => setAttempt(value => value + 1),
  };
}
