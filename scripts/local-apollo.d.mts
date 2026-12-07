export const apolloProfilePath: string;
export function isApolloProfilePath(pathname: string): boolean;
export function localApolloProfile(
  env: Record<string, string | undefined>,
  catalogUrl: URL,
  fetchImpl?: typeof fetch,
): (request: Request) => Promise<Response>;
