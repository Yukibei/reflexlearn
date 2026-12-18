"use client";

import { useState } from "react";
import { ArrowUp, Square } from "lucide-react";

export function ChatInput({
  disabled,
  streaming,
  onSend,
  onStop,
}: {
  disabled: boolean;
  streaming: boolean;
  onSend: (msg: string) => void;
  onStop?: () => void;
}) {
  const [value, setValue] = useState("");

  function submit(): void {
    const message = value.trim();
    if (!message || disabled) return;
    onSend(message);
    setValue("");
  }

  return (
    <div className="flex min-h-24 items-end gap-2 rounded-[20px] border border-[#898989]/20 bg-white/85 p-2.5 shadow-[0_4px_16px_rgb(48_48_48/0.06)] transition-[border-color,box-shadow] duration-200 focus-within:border-[#77621d]/45 focus-within:shadow-[0_4px_20px_rgb(48_48_48/0.10)]">
      <textarea
        rows={3}
        className="field-sizing-content max-h-[min(24dvh,12rem)] min-h-[74px] min-w-0 flex-1 resize-none bg-transparent px-1.5 text-base leading-6 text-[#303030] outline-none placeholder:text-[#898989] disabled:cursor-not-allowed"
        aria-label="向学习导师提问"
        placeholder="有什么想问的？"
        value={value}
        onChange={(event) => setValue(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
            event.preventDefault();
            submit();
          }
        }}
        disabled={disabled}
      />
      <button
        type="button"
        onClick={streaming ? onStop : submit}
        disabled={streaming ? !onStop : disabled || !value.trim()}
        aria-label={streaming ? "停止生成" : "发送消息"}
        title={streaming ? "停止生成" : "发送消息"}
        className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[9px] text-white transition active:scale-95 disabled:cursor-not-allowed disabled:opacity-35 ${streaming ? "bg-[#77621d] hover:bg-[#8b7424]" : "bg-[#303030] hover:bg-[#4a4a4a]"}`}
      >
        {streaming ? <Square size={11} fill="currentColor" aria-hidden /> : <ArrowUp size={17} aria-hidden />}
      </button>
    </div>
  );
}
