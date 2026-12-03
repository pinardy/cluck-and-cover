/// <reference types="vite/client" />

/** A worker's code, bundled, as a string (see the thread plugin in vite.config.ts). */
declare module "*?thread" {
  const code: string;
  export default code;
}
