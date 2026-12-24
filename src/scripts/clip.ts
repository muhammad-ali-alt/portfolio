/** The host does not send pieces of a file, and an iPhone does not play a video without that. So the whole clip is fetched first. */
export const loadClip = (v: HTMLVideoElement) => fetch(v.dataset.src!).then((r) => (r.ok ? r.blob() : Promise.reject(r.status))).then((b) => URL.createObjectURL(b)).catch(() => v.dataset.src!).then((src) => { v.src = src; });
