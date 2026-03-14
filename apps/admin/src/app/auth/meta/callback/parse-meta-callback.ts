export type MetaCallbackParams = {
  token: string | null;
  code: string | null;
  error: string | null;
};

export function parseMetaCallbackParams(url: URL): MetaCallbackParams {
  const hash = new URLSearchParams(url.hash.replace(/^#/, ''));
  const query = url.searchParams;

  return {
    token: hash.get('access_token'),
    code: query.get('code'),
    error:
      hash.get('error_description') ??
      query.get('error_description') ??
      hash.get('error') ??
      query.get('error'),
  };
}
