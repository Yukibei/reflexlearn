"use client";

import { Select } from "radix-ui";
import { Check, ChevronDown, ChevronUp } from "lucide-react";
import styles from "./ResourceLibrary.module.css";

interface Props {
  label: string;
  value: string;
  options: Array<{ value: string; label: string }>;
  onChange: (value: string) => void;
  disabled?: boolean;
  placeholder?: string;
  compact?: boolean;
}

export function ResourceSelect({ label, value, options, onChange, disabled, placeholder, compact = false }: Props) {
  return (
    <Select.Root value={value} onValueChange={onChange} disabled={disabled}>
      <Select.Trigger className={`${styles.selectTrigger} ${compact ? styles.compactSelect : ""}`} aria-label={label}>
        <span className="min-w-0 flex-1 truncate text-left"><Select.Value placeholder={placeholder || "请选择"} /></span>
        <Select.Icon asChild><ChevronDown size={15} aria-hidden /></Select.Icon>
      </Select.Trigger>
      <Select.Portal>
        <Select.Content className={styles.selectContent} position="popper" sideOffset={6} collisionPadding={12}>
          <Select.ScrollUpButton className={styles.selectScroll}><ChevronUp size={14} /></Select.ScrollUpButton>
          <Select.Viewport>
            {options.map((option) => (
              <Select.Item key={option.value} value={option.value} textValue={option.label} className={styles.selectItem}>
                <Select.ItemText>{option.label}</Select.ItemText>
                <Select.ItemIndicator className={styles.selectCheck}><Check size={14} aria-hidden /></Select.ItemIndicator>
              </Select.Item>
            ))}
          </Select.Viewport>
          <Select.ScrollDownButton className={styles.selectScroll}><ChevronDown size={14} /></Select.ScrollDownButton>
        </Select.Content>
      </Select.Portal>
    </Select.Root>
  );
}
