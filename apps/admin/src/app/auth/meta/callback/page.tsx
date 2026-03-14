'use client';

import { useMemo } from 'react';
import { parseMetaCallbackParams } from './parse-meta-callback';

export default function MetaCallbackPage() {
  const callbackData = useMemo(() => {
    if (typeof window === 'undefined') {
      return {
        token: null,
        code: null,
        error: null,
      };
    }

    return parseMetaCallbackParams(new URL(window.location.href));
  }, []);

  return (
    <main style={{ padding: 24, fontFamily: 'sans-serif', lineHeight: 1.5 }}>
      <h1>Meta Auth Callback</h1>
      <p>This page is for local debugging of Meta Business Login redirects.</p>

      <p>
        <strong>Access Token:</strong> {callbackData.token ?? 'Not found'}
      </p>
      <p>
        <strong>Auth Code:</strong> {callbackData.code ?? 'Not found'}
      </p>
      <p>
        <strong>Error:</strong> {callbackData.error ?? 'None'}
      </p>
    </main>
  );
}
