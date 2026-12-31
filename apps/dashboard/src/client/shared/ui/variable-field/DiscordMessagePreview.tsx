import * as React from "react";
import type { PreviewRealData, VariableDescriptor } from "./types";
import { formatToday } from "../../lib/format";
import { buildTokenValues } from "./registry";
import { resolveTemplatePreview } from "./resolvePreview";

interface DiscordEmbedInput {
  title?: string;
  description?: string;
  footer?: string;
  thumbnail?: string;
  image?: string;
  color?: number;
}
interface DiscordMessagePreviewProps {
  variables: VariableDescriptor[];
  real: PreviewRealData;
  content?: string;
  embed?: DiscordEmbedInput;
}

function hexColor(color: number | undefined): string {
  if (color === undefined) return "var(--color-accent)";
  return "#" + color.toString(16).padStart(6, "0");
}

export default function DiscordMessagePreview({ variables, real, content, embed }: DiscordMessagePreviewProps) {
  const values = React.useMemo(() => buildTokenValues(variables, real), [variables, real]);
  const resolve = React.useCallback((s?: string) => (s ? resolveTemplatePreview(s, values) : ""), [values]);

  const hasEmbed = !!(embed && (embed.title || embed.description || embed.footer || embed.thumbnail || embed.image));
  const resolvedContent = resolve(content);
  const thumb = resolve(embed?.thumbnail);
  const image = resolve(embed?.image);

  return (
    <div className="rounded-md bg-surface-container p-3 text-sm">
      <div className="flex gap-3">
        <img src={real.userAvatar} alt="" className="size-10 rounded-full" />
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline gap-2">
            <span className="font-medium text-text">{real.userName}</span>
            <span className="text-[11px] text-text-muted">{formatToday()}</span>
          </div>
          {resolvedContent && <p className="whitespace-pre-wrap wrap-break-word text-text">{resolvedContent}</p>}
          {hasEmbed && (
            <div
              className="mt-1 flex gap-3 rounded-sm bg-surface-lowest p-3"
              style={{ borderInlineStart: `4px solid ${hexColor(embed?.color)}` }}
            >
              <div className="min-w-0 flex-1">
                {embed?.title && <div className="font-semibold text-text">{resolve(embed.title)}</div>}
                {embed?.description && (
                  <div className="whitespace-pre-wrap wrap-break-word text-text-muted">{resolve(embed.description)}</div>
                )}
                {/^https?:\/\//.test(image) && <img src={image} alt="" className="mt-2 max-h-48 rounded-sm" />}
                {embed?.footer && <div className="mt-2 text-[11px] text-text-muted">{resolve(embed.footer)}</div>}
              </div>
              {thumb && /^https?:\/\//.test(thumb) && <img src={thumb} alt="" className="size-16 rounded-sm object-cover" />}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
