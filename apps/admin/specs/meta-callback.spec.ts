import { parseMetaCallbackParams } from '../src/app/auth/meta/callback/parse-meta-callback';

describe('parseMetaCallbackParams', () => {
  it('extracts token from hash and code from query string', () => {
    const url = new URL(
      'http://localhost:3000/auth/meta/callback?code=abc123#access_token=tok_123&token_type=bearer'
    );

    expect(parseMetaCallbackParams(url)).toEqual({
      token: 'tok_123',
      code: 'abc123',
      error: null,
    });
  });

  it('returns error description when login fails', () => {
    const url = new URL(
      'http://localhost:3000/auth/meta/callback#error=access_denied&error_description=User%20denied'
    );

    expect(parseMetaCallbackParams(url)).toEqual({
      token: null,
      code: null,
      error: 'User denied',
    });
  });
});
