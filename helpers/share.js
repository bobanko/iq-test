// Share a link with the system share sheet, or copy it where there's none (desktop).
// onCopied: called after a copy, e.g. to show a toast.
export async function shareLink({ title, text, url }, onCopied = () => {}) {
  const copy = async () => {
    await navigator.clipboard.writeText(url);
    onCopied();
  };

  try {
    if (navigator.share) {
      await navigator.share({ title, text, url });
    } else {
      await copy();
    }
  } catch (err) {
    // closing the share sheet isn't a failure
    if (err.name !== "AbortError") await copy();
  }
}
