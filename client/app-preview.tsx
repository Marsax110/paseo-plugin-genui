import type { PluginTheme, RpcOutput } from "@getpaseo/plugin";
import { useRpc } from "@getpaseo/plugin/client";
import { Icon } from "@getpaseo/plugin/client/react-native";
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
  const title = result.clipped ? "仅显示部分截图，无法交互" : "手机端仅显示截图，无法交互";
  const marker = result.clipped ? theme.colors.statusWarning : theme.colors.accent;
  return (
    <View style={{ gap: 8 }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="放大静态截图"
        accessibilityHint="仅放大图片，不能操作图中的控件"
        onPress={() => setZoomed(true)}
      >
        <Image
          source={{ uri: result.dataUrl }}
          resizeMode="contain"
          onError={() => setResult({ ok: false, error: "图片加载失败。" })}
          style={{ width: "100%", aspectRatio: result.width / result.height, borderRadius: 8 }}
        />
      </Pressable>
      <View
        style={{
          backgroundColor: theme.colors.surface2,
          borderLeftWidth: 3,
          borderLeftColor: marker,
          borderRadius: 8,
          padding: 10,
          gap: 4,
        }}
      >
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          <Icon name={result.clipped ? "AlertTriangle" : "Info"} size={16} color={marker} />
          <Text style={{ flexShrink: 1, color: theme.colors.foreground, fontSize: 14, fontWeight: "600" }}>
            {title}
          </Text>
        </View>
        <Text style={{ color: theme.colors.foreground, fontSize: 13, lineHeight: 20 }}>
          点图可放大。图中按钮不可用，动态内容可能缺失。要操作原页面，请在 Paseo 桌面端或网页版打开这条消息。
        </Text>
      </View>
      {zoomed && (
        <ImageLightbox
          uri={result.dataUrl}
          title={result.clipped ? "部分截图 · 仅供查看" : "静态截图 · 仅供查看"}
          width={result.width}
          height={result.height}
          onClose={() => setZoomed(false)}
        />
      )}
    </View>
  );
}
