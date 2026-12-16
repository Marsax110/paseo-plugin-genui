import type { PluginTheme, RpcOutput } from "@getpaseo/plugin";
import { useRpc } from "@getpaseo/plugin/client";
import React, { useEffect, useState } from "react";
import { Image, Pressable, Text, View } from "react-native";
import type { HostTypography } from "../shared/logic/font";
import { appPreviewRpc } from "../shared/rpc";
import { ImageLightbox } from "./components/image-lightbox";
import { appStyles } from "./web";

type Result = RpcOutput<typeof appPreviewRpc>;

export function AppPreview({ html, theme, typography }: { html: string; theme: PluginTheme; typography?: HostTypography }) {
  const rpc = useRpc(appPreviewRpc);
  const styles = appStyles(theme, typography);
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<Result | null>(null);
  const [zoomed, setZoomed] = useState(false);
  useEffect(() => {
    let live = true;
    setResult(null);
    setZoomed(false);
    void rpc({ html, styles }).then(
      (image) => {
        if (live) setResult(image);
      },
      () => {
        if (live) setResult({ ok: false, error: "截图服务暂不可用。" });
      },
    );
    return () => {
      live = false;
    };
  }, [html, styles, attempt, rpc]);

  const note = { color: theme.colors.foregroundMuted, fontSize: 12 };
  if (!result) return <Text style={note}>正在生成静态预览…</Text>;
  if (!result.ok)
    return (
      <View style={{ gap: 8 }}>
        <Text style={note}>{result.error}</Text>
        <Pressable accessibilityRole="button" onPress={() => setAttempt((n) => n + 1)}>
          <Text style={{ color: theme.colors.accent }}>重新截图</Text>
        </Pressable>
      </View>
    );
  return (
    <View style={{ gap: 6 }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="放大 HTML 截图"
        onPress={() => setZoomed(true)}
      >
        <Image
          source={{ uri: result.dataUrl }}
          resizeMode="contain"
          onError={() => setResult({ ok: false, error: "图片加载失败。" })}
          style={{ width: "100%", aspectRatio: result.width / result.height, borderRadius: 8 }}
        />
      </Pressable>
      <Text style={note}>
        {result.clipped
          ? "部分截图 · 点按放大，完整内容请在桌面端查看"
          : "静态预览 · 点按放大，交互请在桌面端使用"}
      </Text>
      {zoomed && (
        <ImageLightbox
          uri={result.dataUrl}
          title="HTML 预览"
          width={result.width}
          height={result.height}
          onClose={() => setZoomed(false)}
        />
      )}
    </View>
  );
}
