/** A message staff wrote: plain text or an embed. */
export interface MessageBody {
  type: "text" | "embed";
  content?: string;
  embed?: object;
}

/**
 * Whether Discord would refuse this for having nothing in it. A colour alone
 * is not content.
 */
export function isEmptyMessage({ type, content, embed }: MessageBody): boolean {
  if (type === "text") return !content?.trim();
  return !Object.entries(embed ?? {}).some(([key, value]) => {
    if (key === "color") return false;
    return typeof value === "string" ? value.trim() !== "" : Array.isArray(value) && value.length > 0;
  });
}

/** Whether Discord takes this as the address of an embed's image. */
export function isWebLink(text: string): boolean {
  return /^https?:\/\/\S+$/i.test(text) && URL.canParse(text);
}
