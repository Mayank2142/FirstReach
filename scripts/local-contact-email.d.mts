export function localContactEmail(
  apiKey: string | undefined, catalogUrl: URL, emulatorOrigin?: string,
): (request: Request) => Promise<Response>;
