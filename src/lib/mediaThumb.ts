// Small preview URL for admin thumbnails. Cloudinary image URLs get an on-the-fly resize; anything
// else (local /uploads, external URLs, videos) is returned unchanged. Never use for the saved value.
export function thumbUrl(url: string | undefined | null, width = 400): string {
  if (!url) return "";
  return url.replace(
    /(res\.cloudinary\.com\/[^/]+\/image\/upload\/)/,
    `$1c_limit,w_${width},q_auto,f_auto/`
  );
}
