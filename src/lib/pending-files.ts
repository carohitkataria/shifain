/**
 * Files chosen on the homepage, carried to the case page. That move happens
 * inside the open site, so they stay in this tab's memory only; the files go
 * nowhere until the case page sends them.
 */
let held: File[] = [];

export const holdFiles = (files: File[]): void => {
  held = files;
};

/** Hands the files over once. */
export const takeHeldFiles = (): File[] => {
  const files = held;
  held = [];
  return files;
};
