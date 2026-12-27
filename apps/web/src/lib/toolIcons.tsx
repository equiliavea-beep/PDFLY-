import type { LucideIcon } from "lucide-react";
import {
  FileImage,
  FileText,
  Images,
  LayoutGrid,
  ListOrdered,
  Lock,
  Merge,
  Minimize2,
  PenLine,
  RotateCw,
  Scissors,
  Stamp,
  Trash2,
  FileStack,
  Sparkles,
  Languages,
  GitCompareArrows,
  Tags,
  MessageSquareText,
  ScanText,
  Layout,
  Image as ImageIcon,
  Palette,
  PenTool,
  Frame,
  Workflow,
} from "lucide-react";
import type { AiFeature, ToolId } from "@pdfly/shared";

const TOOL_ICONS: Record<string, LucideIcon> = {
  merge: Merge,
  split: Scissors,
  compress: Minimize2,
  rotate: RotateCw,
  "delete-pages": Trash2,
  "images-to-pdf": Images,
  "pdf-to-images": FileImage,
  watermark: Stamp,
  numbering: ListOrdered,
  organize: LayoutGrid,
  protect: Lock,
  sign: PenLine,
  layout: Layout,
  "image-watermark": ImageIcon,
  "selective-rotate": RotateCw,
  "advanced-format": Palette,
  "multi-signature": PenTool,
  encadrement: Frame,
  compare: GitCompareArrows,
  workflow: Workflow,
};

const AI_ICONS: Record<AiFeature, LucideIcon> = {
  summarize: FileText,
  extract: ScanText,
  translate: Languages,
  compare: GitCompareArrows,
  rename: Tags,
  chat: MessageSquareText,
};

export function ToolIcon({ toolId, className }: { toolId: string; className?: string }) {
  const Icon = TOOL_ICONS[toolId] ?? FileStack;
  return <Icon className={className} aria-hidden />;
}

export function AiIcon({ feature, className }: { feature: AiFeature; className?: string }) {
  const Icon = AI_ICONS[feature] ?? Sparkles;
  return <Icon className={className} aria-hidden />;
}
