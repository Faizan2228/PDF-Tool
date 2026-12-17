import {
  FileImage,
  FolderKanban,
  ImagePlus,
  Layers,
  Minimize2,
  PenTool,
  RefreshCw,
  ScanText,
  Scissors,
  ShieldCheck,
} from 'lucide-react';
import { ToolDefinition } from '../types/pdf';

interface ToolIconProps {
  name: ToolDefinition['iconName'];
  className?: string;
}

export function ToolIcon({ name, className = 'w-5 h-5' }: ToolIconProps) {
  switch (name) {
    case 'Layers':
      return <Layers className={className} />;
    case 'Minimize2':
      return <Minimize2 className={className} />;
    case 'Scissors':
      return <Scissors className={className} />;
    case 'ImagePlus':
      return <ImagePlus className={className} />;
    case 'FileImage':
      return <FileImage className={className} />;
    case 'PenTool':
      return <PenTool className={className} />;
    case 'RefreshCw':
      return <RefreshCw className={className} />;
    case 'ShieldCheck':
      return <ShieldCheck className={className} />;
    case 'FolderKanban':
      return <FolderKanban className={className} />;
    case 'ScanText':
      return <ScanText className={className} />;
  }
}
