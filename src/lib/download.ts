/**
 * Saves text as a file from the browser: wrap it in a Blob, point a temporary
 * <a download> link at it, click it, then free the object URL. No server needed.
 */
export function downloadText(name: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}
