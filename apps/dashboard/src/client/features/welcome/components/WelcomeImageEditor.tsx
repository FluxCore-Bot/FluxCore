import { useState, useEffect, useRef } from "react";
import { LoadError } from "../../../shared/components/LoadError";
import {
  Image,
  Palette,
  Type,
  Circle,
  Upload,
  RefreshCw,
  Trash2,
  Sparkles,
  Eye,
  Check,
  Wifi,
  WifiOff,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Label } from "../../../shared/ui/label";
import { Input } from "../../../shared/ui/input";
import { Button } from "../../../shared/ui/button";
import { Switch } from "../../../shared/ui/switch";
import { Slider } from "../../../shared/ui/slider";
import { Separator } from "../../../shared/ui/separator";
import { Badge } from "../../../shared/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../../../shared/ui/select";
import {
  useWelcomeTemplates,
  useWelcomeFonts,
  useWelcomePresets,
  useWelcomeImagePreview,
  useUploadBackground,
  useDeleteBackground,
  type WelcomeImageSettings,
} from "../hooks/useWelcome";
import { useAuth } from "../../../shared/hooks/useAuth";
import { ApiError } from "../../../shared/lib/client";
import { useLatestOnly } from "../image/useLatestOnly";

const PRESET_GRADIENT_COLORS: Record<string, string> = {
  midnight: "from-[#0f0c29] via-[#302b63] to-[#24243e]",
  ocean: "from-[#141e30] to-[#243b55]",
  sunset: "from-[#1a0a2e] via-[#6b2fa0] to-[#d4418e]",
  forest: "from-[#0a1a0a] via-[#1b4332] to-[#2d6a4f]",
  nebula: "from-[#16082b] via-[#4a1a7a] to-[#1a0a3e]",
  ember: "from-[#1a0a0a] via-[#7a1a1a] to-[#3e1a0a]",
};

interface WelcomeImageEditorProps {
  guildId: string;
  settings: WelcomeImageSettings;
  onChange: (settings: WelcomeImageSettings) => void;
  type: "welcome" | "farewell";
}

export function WelcomeImageEditor({
  guildId,
  settings,
  onChange,
  type,
}: WelcomeImageEditorProps) {
  const { t } = useTranslation(["welcome", "common", "errors"]);
  const templateQuery = useWelcomeTemplates();
  const fontQuery = useWelcomeFonts();
  const presetQuery = useWelcomePresets();
  const { data: user } = useAuth();
  const serverPreview = useWelcomeImagePreview(guildId);

  const uploadBg = useUploadBackground(guildId);
  const deleteBg = useDeleteBackground(guildId);

  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewMode, setPreviewMode] = useState<"client" | "server">("client");
  const [previewError, setPreviewError] = useState(false);
  const [isPending, setIsPending] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const rafRef = useRef<number>(0);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const prevUrlRef = useRef<string | null>(null);
  const serverUrlRef = useRef<string | null>(null);
  const clientRender = useLatestOnly();
  const serverRender = useLatestOnly();

  const templates = templateQuery.data?.templates ?? [];
  const fonts = fontQuery.data?.fonts ?? [];
  const presets = presetQuery.data?.backgrounds ?? [];

  const avatarUrl = user?.avatar
    ? `https://cdn.discordapp.com/avatars/${user.userId}/${user.avatar}.png?size=256`
    : "https://cdn.discordapp.com/embed/avatars/0.png";

  // Lazy-init offscreen canvas
  if (!canvasRef.current) {
    canvasRef.current = document.createElement("canvas");
  }

  // Client-side render — instant, no debounce
  useEffect(() => {
    if (previewMode !== "client") return;

    // A server preview still in flight from before the mode switch passes its
    // own guard when it resolves — strand it so it can't overwrite this render.
    serverRender.invalidate();
    const token = clientRender.begin();

    setIsPending(true);
    setPreviewError(false);

    // Cancel any pending RAF
    if (rafRef.current) cancelAnimationFrame(rafRef.current);

    rafRef.current = requestAnimationFrame(async () => {
      try {
        const { renderWelcomeImagePreview } = await import("../image/renderer");
        const result = await renderWelcomeImagePreview({
          settings,
          member: {
            username: user?.username ?? "User",
            displayName: user?.username ?? "User",
            avatarUrl,
          },
          guild: {
            name: "Your Server",
            memberCount: 1234,
          },
        });

        if (!clientRender.isCurrent(token)) {
          // Superseded while we were rendering — drop our own result rather
          // than revoking the newer render's live URL.
          URL.revokeObjectURL(result.url);
          return;
        }

        if (prevUrlRef.current) URL.revokeObjectURL(prevUrlRef.current);
        prevUrlRef.current = result.url;
        setPreviewUrl(result.url);
        setIsPending(false);
      } catch {
        if (!clientRender.isCurrent(token)) return;
        setIsPending(false);
        setPreviewError(true);
      }
    });

    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [settings, previewMode, user, avatarUrl, refreshKey, clientRender, serverRender]);

  // Server-side preview — debounced since it's a network request
  useEffect(() => {
    if (previewMode !== "server") return;

    // Mirror of the client effect: a client render past its RAF cannot be
    // cancelled, so strand it before this preview starts.
    clientRender.invalidate();

    const timer = setTimeout(() => {
      const token = serverRender.begin();

      setIsPending(true);
      setPreviewError(false);

      serverPreview.mutate(
        { settings, type },
        {
          onSuccess: (url) => {
            if (!serverRender.isCurrent(token)) {
              // Superseded while the request was in flight — drop our own
              // result rather than revoking the newer render's live URL.
              URL.revokeObjectURL(url);
              return;
            }
            if (serverUrlRef.current) URL.revokeObjectURL(serverUrlRef.current);
            serverUrlRef.current = url;
            setPreviewUrl(url);
            setIsPending(false);
          },
          onError: (error) => {
            if (!serverRender.isCurrent(token)) return;
            setIsPending(false);
            setPreviewError(true);
            // A rate limit is not a failed render — say so, or it reads as a bug.
            // Two literal t() calls rather than one dynamic key: i18next type-checks
            // literals, so this needs no cast.
            const isRateLimited = error instanceof ApiError && error.status === 429;
            toast.error(
              isRateLimited
                ? t("errors:server.rateLimited")
                : t("imageEditor.toast.previewFailed"),
            );
          },
        },
      );
    }, 400);

    return () => clearTimeout(timer);
  }, [settings, type, previewMode, t, refreshKey, serverRender, clientRender]);

  // Cleanup
  useEffect(() => {
    return () => {
      // Strand in-flight renders first: a completion arriving after this
      // cleanup must drop (and revoke) its own URL instead of committing a
      // fresh object URL into refs nothing will ever revoke again.
      clientRender.invalidate();
      serverRender.invalidate();
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      if (prevUrlRef.current) URL.revokeObjectURL(prevUrlRef.current);
      if (serverUrlRef.current) URL.revokeObjectURL(serverUrlRef.current);
    };
  }, [clientRender, serverRender]);

  function update<K extends keyof WelcomeImageSettings>(
    key: K,
    value: WelcomeImageSettings[K],
  ) {
    onChange({ ...settings, [key]: value });
  }

  function updateNested<
    K extends keyof WelcomeImageSettings,
    V extends WelcomeImageSettings[K],
  >(key: K, field: keyof V & string, value: V[keyof V]) {
    onChange({
      ...settings,
      [key]: { ...((settings[key] ?? {}) as Record<string, unknown>), [field]: value },
    });
  }

  async function handleBackgroundUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 3 * 1024 * 1024) {
      toast.error(t("imageEditor.toast.imageTooLarge"));
      return;
    }

    uploadBg.mutate(file, {
      onSuccess: (result) => {
        update("background", {
          ...settings.background,
          type: "image",
          imageKey: result.key,
        });
        toast.success(t("imageEditor.toast.uploaded"));
      },
      onError: (error) => {
        // Same branch as the preview mutation: a 429 is not a failed upload,
        // and saying "upload failed" makes a throttle read as a bug.
        const isRateLimited = error instanceof ApiError && error.status === 429;
        toast.error(
          isRateLimited
            ? t("errors:server.rateLimited")
            : t("imageEditor.toast.uploadFailed"),
        );
      },
    });
  }

  function handleRemoveBackground() {
    if (settings.background.imageKey) {
      deleteBg.mutate(settings.background.imageKey);
    }
    update("background", {
      ...settings.background,
      type: "color",
      imageKey: undefined,
    });
  }

  // Without its choices the editor would offer empty lists.
  const failed = [templateQuery, fontQuery, presetQuery].filter((q) => q.isError && !q.data);
  if (failed.length > 0) {
    return (
      <LoadError
        error={failed[0].error}
        onRetry={() => failed.forEach((q) => void q.refetch())}
        isRetrying={failed.some((q) => q.isFetching)}
      />
    );
  }

  return (
    <div className="space-y-6">
      {/* Live Preview */}
      <div>
        <div className="mb-2 flex items-center gap-2">
          <Eye className="h-4 w-4 text-text-muted" />
          <Label className="text-sm font-semibold">{t("imageEditor.livePreview")}</Label>
          <div className="flex items-center gap-1 ms-auto">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                const mode = previewMode === "client" ? "server" : "client";
                setPreviewMode(mode);
              }}
              title={previewMode === "client"
                ? t("imageEditor.switchToServer")
                : t("imageEditor.switchToClient")}
            >
              {previewMode === "client" ? (
                <Wifi className="h-3 w-3 text-success" />
              ) : (
                <WifiOff className="h-3 w-3 text-warning" />
              )}
              <span className="ms-1 text-xs">
                {previewMode === "client" ? t("imageEditor.clientMode") : t("imageEditor.serverMode")}
              </span>
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                if (prevUrlRef.current) {
                  URL.revokeObjectURL(prevUrlRef.current);
                  prevUrlRef.current = null;
                }
                if (serverUrlRef.current) {
                  URL.revokeObjectURL(serverUrlRef.current);
                  serverUrlRef.current = null;
                }
                setPreviewUrl(null);
                setPreviewError(false);
                setRefreshKey((k) => k + 1);
              }}
              disabled={isPending}
            >
              <RefreshCw className={`me-1 h-3 w-3 ${isPending ? "animate-spin" : ""}`} />
              {t("common:actions.refresh")}
            </Button>
          </div>
        </div>
        <div
          aria-busy={isPending}
          className="overflow-hidden rounded-lg border border-border/50 bg-background"
        >
          {previewUrl ? (
            <img
              src={previewUrl}
              alt={t("imageEditor.previewAlt", { type })}
              className="w-full"
            />
          ) : (
            <div className="flex h-48 items-center justify-center text-sm text-text-muted">
              {isPending
                ? t("imageEditor.generatingPreview")
                : t("imageEditor.previewPlaceholder")}
            </div>
          )}
        </div>
        {previewError && (
          <p className="mt-1 text-xs text-danger">
            {t("imageEditor.previewFailedHint")}
          </p>
        )}
        <div aria-live="polite" className="sr-only">
          {isPending ? t("imageEditor.generatingPreview") : ""}
        </div>
      </div>

      <Separator />

      {/* Template Selection */}
      <div>
        <div className="mb-3 flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-primary" />
          <Label className="text-sm font-semibold">{t("imageEditor.template")}</Label>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {templates.map((tpl) => {
            const selected = settings.template === tpl.name;
            return (
              <button
                key={tpl.name}
                type="button"
                aria-pressed={selected}
                onClick={() => update("template", tpl.name)}
                className={`relative rounded-lg border p-3 text-start transition-all ${
                  selected
                    ? "border-primary bg-primary/10 ring-2 ring-primary/30"
                    : "border-border/50 hover:border-border"
                }`}
              >
                {selected && (
                  <>
                    <Check
                      className="absolute end-2 top-2 h-4 w-4 text-primary"
                      aria-hidden="true"
                    />
                    <span className="sr-only">{t("common:labels.active")}</span>
                  </>
                )}
                <span className="text-sm font-medium">{tpl.displayName}</span>
                <p className="mt-0.5 text-xs text-text-muted line-clamp-2">
                  {tpl.description}
                </p>
              </button>
            );
          })}
        </div>
      </div>

      <Separator />

      {/* Background */}
      <div>
        <div className="mb-3 flex items-center gap-2">
          <Image className="h-4 w-4 text-primary" />
          <Label className="text-sm font-semibold">{t("imageEditor.background.title")}</Label>
        </div>

        <div className="mb-4 flex gap-2">
          {(["color", "preset", "image"] as const).map((bgType) => (
            <Button
              key={bgType}
              variant={settings.background.type === bgType ? "default" : "outline"}
              size="sm"
              onClick={() =>
                update("background", { ...settings.background, type: bgType })
              }
            >
              {bgType === "color" && t("imageEditor.background.solidColor")}
              {bgType === "preset" && t("imageEditor.background.gradient")}
              {bgType === "image" && t("imageEditor.background.customImage")}
            </Button>
          ))}
        </div>

        {settings.background.type === "color" && (
          <div className="flex items-center gap-3">
            <input
              type="color"
              aria-label={t("imageEditor.background.colorPicker")}
              value={settings.background.color}
              onChange={(e) =>
                updateNested("background", "color", e.target.value)
              }
              className="h-10 w-10 cursor-pointer rounded border border-border/50"
            />
            <Input
              aria-label={t("imageEditor.background.colorHex")}
              value={settings.background.color}
              onChange={(e) =>
                updateNested("background", "color", e.target.value)
              }
              className="w-28"
              placeholder="#1a1a2e"
            />
          </div>
        )}

        {settings.background.type === "preset" && (
          <div className="grid grid-cols-3 gap-2">
            {presets.map((name) => {
              const selected = settings.background.preset === name;
              return (
                <button
                  key={name}
                  type="button"
                  aria-pressed={selected}
                  onClick={() =>
                    update("background", {
                      ...settings.background,
                      type: "preset",
                      preset: name,
                    })
                  }
                  className={`relative flex h-16 items-center justify-center rounded-lg border bg-gradient-to-br transition-all ${
                    PRESET_GRADIENT_COLORS[name] ?? ""
                  } ${
                    selected
                      ? "border-primary ring-2 ring-primary/30"
                      : "border-border/50 hover:border-border"
                  }`}
                >
                  {selected && (
                    <>
                      <Check
                        className="absolute end-1.5 top-1.5 h-4 w-4 text-white drop-shadow"
                        aria-hidden="true"
                      />
                      <span className="sr-only">{t("common:labels.active")}</span>
                    </>
                  )}
                  <span className="text-xs font-medium capitalize text-white/80">
                    {name}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {settings.background.type === "image" && (
          <div className="space-y-3">
            <input
              ref={fileInputRef}
              type="file"
              aria-label={t("imageEditor.background.uploadImage")}
              accept="image/jpeg,image/png,image/webp"
              onChange={handleBackgroundUpload}
              className="hidden"
            />
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => fileInputRef.current?.click()}
                disabled={uploadBg.isPending}
              >
                <Upload className="me-1 h-3 w-3" />
                {uploadBg.isPending
                  ? t("imageEditor.background.uploading")
                  : t("imageEditor.background.upload")}
              </Button>
              {settings.background.imageKey && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleRemoveBackground}
                >
                  <Trash2 className="me-1 h-3 w-3" />
                  {t("common:actions.remove")}
                </Button>
              )}
            </div>
            {settings.background.imageKey && (
              <Badge variant="outline" className="text-xs">
                {t("imageEditor.background.set")}
              </Badge>
            )}
            <p className="text-xs text-text-muted">
              {t("imageEditor.background.fileHint")}
            </p>
          </div>
        )}
      </div>

      {/* Overlay */}
      <div>
        <div className="mb-3 flex items-center justify-between">
          <Label htmlFor="welcomeimageeditor-field-1" className="text-sm font-semibold">{t("imageEditor.overlay.title")}</Label>
          <Switch id="welcomeimageeditor-field-1"
            checked={settings.overlay.enabled}
            onCheckedChange={(v) => updateNested("overlay", "enabled", v)}
          />
        </div>
        {settings.overlay.enabled && (
          <div className="flex items-center gap-4">
            <span className="text-xs text-text-muted">{t("imageEditor.overlay.opacity")}</span>
            <Slider
              value={[settings.overlay.opacity * 100]}
              onValueChange={([v]) =>
                updateNested("overlay", "opacity", v / 100)
              }
              max={100}
              step={5}
              className="flex-1"
            />
            <span className="w-8 text-xs text-text-muted">
              {Math.round(settings.overlay.opacity * 100)}%
            </span>
          </div>
        )}
      </div>

      <Separator />

      {/* Avatar */}
      <div>
        <div className="mb-3 flex items-center gap-2">
          <Circle className="h-4 w-4 text-primary" />
          <Label className="text-sm font-semibold">{t("imageEditor.avatar.title")}</Label>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <Label htmlFor={`${type}-avatar-shape`} className="text-xs">{t("imageEditor.avatar.shape")}</Label>
            <Select
              value={settings.avatar.shape}
              onValueChange={(v) =>
                updateNested("avatar", "shape", v as "circle" | "rounded" | "square")
              }
            >
              <SelectTrigger id={`${type}-avatar-shape`} className="mt-1">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="circle">{t("imageEditor.avatar.shapeCircle")}</SelectItem>
                <SelectItem value="rounded">{t("imageEditor.avatar.shapeRounded")}</SelectItem>
                <SelectItem value="square">{t("imageEditor.avatar.shapeSquare")}</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label className="text-xs">{t("imageEditor.avatar.borderWidth")}</Label>
            <Slider
              value={[settings.avatar.borderWidth]}
              onValueChange={([v]) => updateNested("avatar", "borderWidth", v)}
              max={12}
              step={1}
              className="mt-3"
            />
          </div>
          <div>
            <Label className="text-xs">{t("imageEditor.avatar.borderColor")}</Label>
            <div className="mt-1 flex items-center gap-2">
              <input
                type="color"
                aria-label={t("imageEditor.avatar.borderColorPicker")}
                value={settings.avatar.borderColor}
                onChange={(e) =>
                  updateNested("avatar", "borderColor", e.target.value)
                }
                className="h-8 w-8 cursor-pointer rounded"
              />
              <Input
                aria-label={t("imageEditor.avatar.borderColorHex")}
                value={settings.avatar.borderColor}
                onChange={(e) =>
                  updateNested("avatar", "borderColor", e.target.value)
                }
                className="w-28"
              />
            </div>
          </div>
          <div>
            <div className="flex items-center gap-2">
              <Label htmlFor="welcomeimageeditor-field-2" className="text-xs">{t("imageEditor.avatar.glowEffect")}</Label>
              <Switch id="welcomeimageeditor-field-2"
                checked={settings.avatar.glowEnabled}
                onCheckedChange={(v) =>
                  updateNested("avatar", "glowEnabled", v)
                }
              />
            </div>
            {settings.avatar.glowEnabled && (
              <div className="mt-2 flex items-center gap-2">
                <input
                  type="color"
                  aria-label={t("imageEditor.avatar.glowColorPicker")}
                  value={settings.avatar.glowColor}
                  onChange={(e) =>
                    updateNested("avatar", "glowColor", e.target.value)
                  }
                  className="h-8 w-8 cursor-pointer rounded"
                />
                <Input
                  aria-label={t("imageEditor.avatar.glowColorHex")}
                  value={settings.avatar.glowColor}
                  onChange={(e) =>
                    updateNested("avatar", "glowColor", e.target.value)
                  }
                  className="w-28"
                />
              </div>
            )}
          </div>
        </div>
      </div>

      <Separator />

      {/* Typography */}
      <div>
        <div className="mb-3 flex items-center gap-2">
          <Type className="h-4 w-4 text-primary" />
          <Label className="text-sm font-semibold">{t("imageEditor.typography.title")}</Label>
        </div>

        {/* Title (Username) */}
        <div className="mb-4">
          <Label className="text-xs text-text-muted">{t("imageEditor.typography.titleSection")}</Label>
          <div className="mt-2 grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <Label htmlFor={`${type}-title-font`} className="text-xs">{t("imageEditor.typography.font")}</Label>
              <Select
                value={settings.title.font}
                onValueChange={(v) => updateNested("title", "font", v)}
              >
                <SelectTrigger id={`${type}-title-font`} className="mt-1">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {fonts.map((f) => (
                    <SelectItem key={f.name} value={f.name}>
                      {f.displayName}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-xs">{t("imageEditor.typography.color")}</Label>
              <div className="mt-1 flex items-center gap-2">
                <input
                  type="color"
                  aria-label={t("imageEditor.typography.titleColorPicker")}
                  value={settings.title.color}
                  onChange={(e) => updateNested("title", "color", e.target.value)}
                  className="h-8 w-8 cursor-pointer rounded"
                />
                <Input
                  aria-label={t("imageEditor.typography.titleColorHex")}
                  value={settings.title.color}
                  onChange={(e) => updateNested("title", "color", e.target.value)}
                  className="w-24"
                />
              </div>
            </div>
            <div>
              <Label className="text-xs">{t("imageEditor.typography.size")}</Label>
              <Slider
                value={[settings.title.size]}
                onValueChange={([v]) => updateNested("title", "size", v)}
                min={16}
                max={56}
                step={2}
                className="mt-3"
              />
            </div>
          </div>
        </div>

        {/* Subtitle (Custom text) */}
        <div>
          <Label className="text-xs text-text-muted">{t("imageEditor.typography.subtitleSection")}</Label>
          <div className="mt-2 space-y-3">
            <div>
              <Label htmlFor={`${type}-subtitle-text`} className="text-xs">{t("imageEditor.typography.text")}</Label>
              <Input
                id={`${type}-subtitle-text`}
                value={settings.subtitle.text}
                onChange={(e) => updateNested("subtitle", "text", e.target.value)}
                placeholder={t("imageEditor.typography.subtitlePlaceholder")}
                className="mt-1"
              />
              <p className="mt-1 text-xs text-text-muted">
                {t("imageEditor.typography.subtitleVariables")}
              </p>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <Label htmlFor={`${type}-subtitle-font`} className="text-xs">{t("imageEditor.typography.font")}</Label>
                <Select
                  value={settings.subtitle.font}
                  onValueChange={(v) => updateNested("subtitle", "font", v)}
                >
                  <SelectTrigger id={`${type}-subtitle-font`} className="mt-1">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {fonts.map((f) => (
                      <SelectItem key={f.name} value={f.name}>
                        {f.displayName}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label className="text-xs">{t("imageEditor.typography.color")}</Label>
                <div className="mt-1 flex items-center gap-2">
                  <input
                    type="color"
                    aria-label={t("imageEditor.typography.subtitleColorPicker")}
                    value={settings.subtitle.color}
                    onChange={(e) =>
                      updateNested("subtitle", "color", e.target.value)
                    }
                    className="h-8 w-8 cursor-pointer rounded"
                  />
                  <Input
                    aria-label={t("imageEditor.typography.subtitleColorHex")}
                    value={settings.subtitle.color}
                    onChange={(e) =>
                      updateNested("subtitle", "color", e.target.value)
                    }
                    className="w-24"
                  />
                </div>
              </div>
              <div>
                <Label className="text-xs">{t("imageEditor.typography.size")}</Label>
                <Slider
                  value={[settings.subtitle.size]}
                  onValueChange={([v]) => updateNested("subtitle", "size", v)}
                  min={12}
                  max={36}
                  step={1}
                  className="mt-3"
                />
              </div>
            </div>
          </div>
        </div>
      </div>

      <Separator />

      {/* Accent Color & Delivery */}
      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
        <div>
          <div className="mb-2 flex items-center gap-2">
            <Palette className="h-4 w-4 text-primary" />
            <Label className="text-sm font-semibold">{t("imageEditor.accent.title")}</Label>
          </div>
          <div className="flex items-center gap-2">
            <input
              type="color"
              aria-label={t("imageEditor.accent.colorPicker")}
              value={settings.accentColor}
              onChange={(e) => update("accentColor", e.target.value)}
              className="h-10 w-10 cursor-pointer rounded border border-border/50"
            />
            <Input
              aria-label={t("imageEditor.accent.colorHex")}
              value={settings.accentColor}
              onChange={(e) => update("accentColor", e.target.value)}
              className="w-28"
            />
          </div>
          <p className="mt-1 text-xs text-text-muted">
            {t("imageEditor.accent.hint")}
          </p>
        </div>

        <div>
          <Label htmlFor={`${type}-delivery-mode`} className="mb-2 text-sm font-semibold">{t("imageEditor.delivery.title")}</Label>
          <Select
            value={settings.sendMode}
            onValueChange={(v) =>
              update("sendMode", v as "with" | "before" | "only")
            }
          >
            <SelectTrigger id={`${type}-delivery-mode`}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="with">{t("imageEditor.delivery.with")}</SelectItem>
              <SelectItem value="before">{t("imageEditor.delivery.before")}</SelectItem>
              <SelectItem value="only">{t("imageEditor.delivery.only")}</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>
    </div>
  );
}
