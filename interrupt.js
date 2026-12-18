import { AsyncLocalStorage } from "node:async_hooks";
export const background = new AsyncLocalStorage();
export const interrupted = () => background.getStore()?.throwIfAborted();
