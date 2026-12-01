/**
 * Hands a file to the person. On a phone that is the share sheet (Save to
 * Files, AirDrop, another app), because an app on the home screen has no
 * downloads folder to speak of; elsewhere it is a plain download. Closing the
 * share sheet without choosing is not a failure: the answer is false, and true
 * when the file went somewhere.
 */
export async function saveFile(file: File): Promise<boolean> {
  const onPhone = window.matchMedia("(pointer: coarse)").matches;
  if (onPhone && "canShare" in navigator && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return true;
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return false;
      throw error;
    }
  }
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = file.name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  // the download has the file by the time this runs; until then the address must stay valid
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
  return true;
}

/** Hands over a file made of text, the same way. */
export async function saveTextFile(name: string, text: string, type: string): Promise<void> {
  await saveFile(new File([text], name, { type }));
}
