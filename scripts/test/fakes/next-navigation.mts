/** Stands in for next/navigation, which needs a browser build of React: a redirect or a 404 is an error the test can catch. */
export function redirect(url: string): never {
  throw new Error(`redirect:${url}`);
}
export function notFound(): never {
  throw new Error("notFound");
}
