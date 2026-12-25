/** Share targets. All must run inside a user gesture. See spec/sharing.md. */

export function fileFor(blob: Blob, name: string) {
  return new File([blob], name, { type: 'image/png' });
}

export function canNativeShare(file: File) {
  try { return !!navigator.canShare?.({ files: [file] }); } catch { return false; }
}

export async function nativeShare(file: File, text: string): Promise<string> {
  try {
    await navigator.share({ files: [file], text, title: 'Flagstaff Racers' });
    return 'Shared!';
  } catch (e) {
    if ((e as DOMException).name === 'AbortError') return '';
    throw e;
  }
}

export function savePicture(blob: Blob, name: string): string {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = name;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return `Saved ${name} to your Downloads.`;
}

export async function copyPicture(blob: Blob): Promise<string> {
  await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
  return 'Picture copied. Paste it into a chat.';
}

export function openWhatsApp(blob: Blob, name: string, text: string): string {
  savePicture(blob, name);
  window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener');
  return 'Picture saved. Attach it in WhatsApp.';
}

export function openEmail(blob: Blob, name: string, text: string): string {
  savePicture(blob, name);
  location.href = `mailto:?subject=${encodeURIComponent('Beat my Flagstaff Racers time!')}&body=${encodeURIComponent(text)}`;
  return 'Picture saved. Attach it to your email.';
}
