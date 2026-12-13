import './texty.js';

const api = globalThis.Texty;

export const Editor = api.Editor;
export const createEditor = api.create;
export const sanitize = api.sanitize;
export const findUnsupported = api.findUnsupported;
export default api;
